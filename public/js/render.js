// Draws the world on a canvas: a cached tile layer, then objects,
// creatures, players, typing bubbles and effects on top every frame.

import { MAPS, NPCS, CREATURES, mapObjects } from '/shared/world.js';
import { festiveOn } from '/shared/season.js';
import { FINGER_COLORS, fingerFor } from '/shared/keys.js';

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cache = {};
    this.size = 48;
    this.dpr = 1;
    this.cam = { x: 0, y: 0 };
    this.flakes = Array.from({ length: 90 }, () => ({
      x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 2.5, v: 0.03 + Math.random() * 0.05, p: Math.random() * 6,
    }));
    this.resize();
    // The stage grows and shrinks as the keyboard slides in and out.
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.w = r.width;
    this.h = r.height;
    // Tile size follows the window, not the stage, so the world doesn't zoom
    // in and out every time the keyboard appears.
    const size = Math.max(36, Math.min(64, Math.floor(Math.min(innerWidth / 17, (innerHeight * 0.62) / 10))));
    if (size !== this.size || dpr !== this.dpr) this.cache = {};
    this.size = size;
    this.dpr = dpr;
  }

  emoji(ch, x, y, px, ctx = this.ctx) {
    // Chrome tints colour emoji with fillStyle's alpha, so reset it to opaque.
    ctx.fillStyle = '#000';
    ctx.font = `${px}px ${EMOJI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, x, y);
  }

  tileLayer(mapId) {
    const snow = festiveOn();
    const key = `${mapId}:${snow}`;
    if (this.cache[key]) return this.cache[key];
    const map = MAPS[mapId];
    const s = this.size;
    const rows = map.tiles;
    const c = document.createElement('canvas');
    c.width = rows[0].length * s * this.dpr;
    c.height = rows.length * s * this.dpr;
    const g = c.getContext('2d');
    g.scale(this.dpr, this.dpr);

    const grass = (x, y) => {
      if (snow) g.fillStyle = hash(x, y) > 0.5 ? '#f4f8fc' : '#eaf2f9';
      else g.fillStyle = hash(x, y) > 0.5 ? '#8fd16a' : '#88cb63';
      g.fillRect(x * s, y * s, s, s);
      if (hash(y, x) > 0.8) {
        g.fillStyle = snow ? '#d3e3f0' : '#76b955';
        g.fillRect(x * s + s * 0.3, y * s + s * 0.55, 2, 6);
        g.fillRect(x * s + s * 0.38, y * s + s * 0.5, 2, 8);
      }
    };

    rows.forEach((row, y) => {
      [...row].forEach((t, x) => {
        const px = x * s;
        const py = y * s;
        const cx = px + s / 2;
        const cy = py + s / 2;
        switch (t) {
          case '=':
          case 'b':
            g.fillStyle = t === 'b' ? '#b98552' : snow ? '#e3d6bd' : '#ecd9a6';
            g.fillRect(px, py, s, s);
            g.fillStyle = t === 'b' ? '#8d6238' : '#dcc58b';
            if (t === 'b') for (let i = 1; i < 4; i++) g.fillRect(px, py + (i * s) / 4, s, 2);
            else if (hash(x, y) > 0.6) g.fillRect(px + s * hash(y, x), py + s * 0.6, 4, 3);
            break;
          case '~': {
            g.fillStyle = snow ? '#a9dcf0' : '#5ec4e8';
            g.fillRect(px, py, s, s);
            g.strokeStyle = 'rgba(255,255,255,0.55)';
            g.lineWidth = 2;
            g.beginPath();
            const oy = py + s * (0.3 + 0.4 * hash(x, y));
            g.moveTo(px + s * 0.2, oy);
            g.quadraticCurveTo(px + s * 0.35, oy - 5, px + s * 0.5, oy);
            g.quadraticCurveTo(px + s * 0.65, oy + 5, px + s * 0.8, oy);
            g.stroke();
            break;
          }
          case 'H': {
            const roof = (rows[y - 1]?.[x] ?? '#') !== 'H';
            g.fillStyle = roof ? '#d9774b' : '#f6ecd6';
            g.fillRect(px, py, s, s);
            g.fillStyle = roof ? '#c2603a' : '#e3d5b5';
            if (roof) for (let i = 0; i < 3; i++) g.fillRect(px, py + (i * s) / 3 + s / 6, s, 3);
            if (roof && snow) {
              g.fillStyle = '#ffffff';
              g.fillRect(px, py, s, s * 0.3);
            }
            else if ((x + y) % 2) g.fillRect(px + s * 0.3, py + s * 0.25, s * 0.4, s * 0.45);
            break;
          }
          case 'C':
            g.fillStyle = '#ecd9a6';
            g.fillRect(px, py, s, s);
            this.emoji('🏛️', cx, cy, s * 0.8, g);
            break;
          case 'f':
            grass(x, y);
            g.fillStyle = '#a0703c';
            g.fillRect(px, py + s * 0.35, s, s * 0.1);
            g.fillRect(px, py + s * 0.6, s, s * 0.1);
            g.fillRect(px + s * 0.1, py + s * 0.25, s * 0.12, s * 0.55);
            g.fillRect(px + s * 0.78, py + s * 0.25, s * 0.12, s * 0.55);
            break;
          case '#':
            grass(x, y);
            if (snow) this.emoji(hash(x, y) > 0.8 ? '🎄' : '🌲', cx, cy, s * 0.95, g);
            else this.emoji(hash(x, y) > 0.35 ? '🌳' : '🌲', cx, cy, s * 0.95, g);
            break;
          case 'r':
            grass(x, y);
            this.emoji('🪨', cx, cy, s * 0.8, g);
            break;
          case ',':
            grass(x, y);
            if (snow) this.emoji('❄️', cx, cy, s * 0.3, g);
            else this.emoji(['🌼', '🌸', '🌷'][Math.floor(hash(x, y) * 3)], cx, cy, s * 0.45, g);
            break;
          default:
            grass(x, y);
        }
      });
    });
    this.cache[key] = c;
    return c;
  }

  /** state: see Game.renderState() */
  draw(st) {
    const { ctx, size: s } = this;
    const map = MAPS[st.map];
    const mw = map.tiles[0].length * s;
    const mh = map.tiles.length * s;
    const t = performance.now() / 1000;

    // Camera follows the player, clamped to the map edges.
    const want = (pos, view, total) => (total <= view ? (total - view) / 2 : Math.min(Math.max(pos - view / 2, 0), total - view));
    this.cam.x = want(st.me.rx * s + s / 2, this.w, mw);
    this.cam.y = want(st.me.ry * s + s / 2, this.h, mh);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#4f8f3a';
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.save();
    ctx.translate(-Math.round(this.cam.x), -Math.round(this.cam.y));
    ctx.drawImage(this.tileLayer(st.map), 0, 0, mw, mh);

    const center = (x, y) => [x * s + s / 2, y * s + s / 2];

    // "What next?" guide: a shimmering golden trail on the ground.
    if (st.guidePath) {
      st.guidePath.forEach(([x, y], i) => {
        const [cx, cy] = center(x, y);
        const glow = 0.5 + 0.5 * Math.sin(t * 6 - i * 0.6);
        ctx.fillStyle = `rgba(255, 196, 0, ${0.35 + 0.5 * glow})`;
        ctx.beginPath();
        ctx.arc(cx, cy, s * (0.1 + 0.06 * glow), 0, Math.PI * 2);
        ctx.fill();
      });
    }
    if (st.guideTarget) {
      const [cx, cy] = center(st.guideTarget.x, st.guideTarget.y);
      ctx.strokeStyle = 'rgba(255, 190, 0, 0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, s * (0.55 + 0.08 * Math.sin(t * 5)), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Objects
    for (const o of mapObjects(st.map)) {
      if (!st.objectVisible(o)) continue;
      const [cx, cy] = center(o.x, o.y);
      if (o.kind === 'portal') {
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 3);
        this.emoji('✨', cx, cy, s * 0.6);
        ctx.globalAlpha = 1;
        if (o.label !== false) this.label(MAPS[o.to].name, cx + s / 2 * (MAPS[st.map].objects.some((p) => p.kind === 'portal' && p.x === o.x + 1 && p.y === o.y) ? 1 : 0), cy - s * 0.6, 13);
      } else if (o.kind === 'npc') {
        const npc = NPCS[o.id];
        this.shadow(cx, cy, s);
        this.emoji(npc.emoji, cx, cy + Math.sin(t * 2 + o.x) * 2, s * 0.8);
        this.label(npc.name, cx, cy + s * 0.55, 12);
        if (st.targetId === o.id) this.marker(cx, cy - s * 0.65, t);
      } else if (o.kind === 'sign') {
        this.emoji(o.emoji, cx, cy - (o.size ? s * 0.15 : 0), s * 0.7 * (o.size || 1));
      } else if (o.kind === 'reed' || o.kind === 'present') {
        this.emoji(o.kind === 'reed' ? '🌾' : '🎁', cx, cy + Math.sin(t * 2 + o.y) * 2, s * (o.kind === 'reed' ? 0.75 : 0.6));
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 4 + o.x);
        this.emoji('✨', cx + s * 0.3, cy - s * 0.3, s * 0.3);
        ctx.globalAlpha = 1;
      }
    }

    // Creatures
    for (const c of st.creatures) {
      const [cx, cy] = center(c.rx, c.ry);
      const def = CREATURES[c.kind];
      this.shadow(cx, cy, s);
      const hop = c.state === 'idle' ? Math.abs(Math.sin(t * 3 + c.x)) * 3 : 0;
      this.emoji(def.emoji, cx, cy - hop, s * (c.kind === 'goat' ? 0.9 : 0.75));
      if (c.state === 'asleep') this.emoji('💤', cx + s * 0.35, cy - s * 0.4, s * 0.35);
      if (c.state === 'busy') this.emoji('💫', cx, cy - s * 0.55, s * 0.35);
      if (st.targetId === 'goat' && c.kind === 'goat') this.marker(cx, cy - s * 0.7, t);
    }

    // Players (others first, then me on top)
    for (const p of [...st.others, st.me]) {
      const [cx, cy] = center(p.rx, p.ry);
      if (p === st.me) {
        ctx.fillStyle = 'rgba(255, 236, 140, 0.55)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + s * 0.3, s * 0.42, s * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
      } else this.shadow(cx, cy, s);
      // Riding Sparkle: the unicorn underneath, the hero perched on top.
      const ay = p.mounted ? cy - s * 0.32 : cy;
      const as = p.mounted ? 0.55 : 0.8;
      if (p.mounted) this.emoji('🦄', cx, cy + s * 0.05 + Math.sin(t * 10) * 1.5, s * 0.85);
      this.emoji(p.avatar, cx, ay, s * as);
      if (p.scarf) this.emoji('🧣', cx + s * 0.05, ay + s * as * 0.42, s * as * 0.45);
      if (p.hat) this.emoji(p.hat, cx, ay - s * as * 0.52, s * as * 0.5);
      if (p !== st.me || !st.tokens.length) this.label(p.name, cx, cy + s * 0.58, 13, p === st.me ? '#fff3c4' : 'white');
      if (p.busy) this.emoji('🎶', cx + s * 0.35, cy - s * 0.35, s * 0.3);
      if (p.emote && performance.now() < p.emoteUntil) this.bubble(p.emote, cx, cy - s * 0.9);
    }

    // Typing bubbles for type-to-move
    for (const tok of st.tokens) {
      const [cx, cy] = center(tok.x, tok.y);
      this.tokenBubble(tok.text, tok.typed, cx, cy, s, tok.dim);
    }

    // Arrow pointing toward the quest target when it is far away.
    if (st.arrowTo) {
      const [mx, my] = center(st.me.rx, st.me.ry);
      const [tx, ty] = center(st.arrowTo.x, st.arrowTo.y);
      const d = Math.hypot(tx - mx, ty - my);
      if (d > s * 3.5) {
        const a = Math.atan2(ty - my, tx - mx);
        const r = s * (1.05 + 0.08 * Math.sin(t * 5));
        ctx.save();
        ctx.translate(mx + Math.cos(a) * r, my + Math.sin(a) * r);
        ctx.rotate(a);
        ctx.fillStyle = '#ffd54f';
        ctx.strokeStyle = '#8a6d00';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s * 0.22, 0);
        ctx.lineTo(-s * 0.12, -s * 0.16);
        ctx.lineTo(-s * 0.12, s * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Floating effects
    for (const fx of st.effects) {
      const age = (performance.now() - fx.born) / 1000;
      const [cx, cy] = center(fx.x, fx.y);
      ctx.globalAlpha = Math.max(0, 1 - age / 1.5);
      // Small effects (Sparkle's snowflakes) drift down; big ones float up.
      this.emoji(fx.text, cx + (fx.small ? Math.sin(age * 6 + fx.x) * s * 0.1 : 0), cy + (fx.small ? age * s * 0.3 : -age * s), s * (fx.small ? 0.3 : 0.5));
      ctx.globalAlpha = 1;
    }

    ctx.restore();
    if (festiveOn()) this.snowfall(t);
  }

  snowfall(t) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const f of this.flakes) {
      const y = ((f.y + t * f.v) % 1) * (this.h + 10) - 5;
      const x = ((f.x + Math.sin(t * 0.8 + f.p) * 0.01) % 1) * this.w;
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  shadow(cx, cy, s) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.32, s * 0.3, s * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  marker(cx, cy, t) {
    this.emoji('❗', cx, cy + Math.sin(t * 5) * 4, this.size * 0.45);
  }

  label(text, cx, cy, px, fill = 'white') {
    const ctx = this.ctx;
    ctx.font = `700 ${px}px ui-rounded, 'Trebuchet MS', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(45,42,74,0.85)';
    ctx.strokeText(text, cx, cy);
    ctx.fillStyle = fill;
    ctx.fillText(text, cx, cy);
  }

  bubble(text, cx, cy) {
    const ctx = this.ctx;
    ctx.font = `700 15px ui-rounded, 'Trebuchet MS', sans-serif`;
    const w = ctx.measureText(text).width + 18;
    ctx.fillStyle = 'white';
    this.roundRect(cx - w / 2, cy - 14, w, 28, 12);
    ctx.fill();
    ctx.fillStyle = '#2d2a4a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy);
  }

  tokenBubble(text, typed, cx, cy, s, dim) {
    const ctx = this.ctx;
    const px = Math.round(s * 0.36);
    ctx.font = `700 ${px}px ui-monospace, Menlo, Consolas, monospace`;
    const w = Math.max(s * 0.46, ctx.measureText(text).width + s * 0.2);
    const h = s * 0.46;
    const color = FINGER_COLORS[fingerFor(text[typed] ?? text[0])];
    ctx.globalAlpha = dim ? 0.35 : 0.95;
    ctx.fillStyle = 'white';
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    this.roundRect(cx - w / 2, cy - h / 2, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let x = cx - ctx.measureText(text).width / 2;
    [...text].forEach((ch, i) => {
      ctx.fillStyle = i < typed ? '#4caf50' : '#2d2a4a';
      ctx.fillText(ch, x, cy + 1);
      x += ctx.measureText(ch).width;
    });
    ctx.globalAlpha = 1;
  }

  roundRect(x, y, w, h, r) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
