// On-screen keyboard plus two cartoon hands. Shows which keys are unlocked,
// lights up the next key(s), and wiggles the finger that should press them.
// Fingers use the same colours as the keys they own.

import { KEY_ROWS, FINGER_COLORS, FINGER_NAMES, fingerFor, baseKey, needsShift, shiftSideFor, LETTER_ORDER } from '/shared/keys.js';
import { canType } from '/shared/skill.js';

const SVG = 'http://www.w3.org/2000/svg';

// Left hand in a 200x200 box: [finger id, x, top y, length, tilt in degrees].
// The right hand is the mirror image (pinky 7 ... pointer 4).
const LEFT_FINGERS = [
  [0, 20, 66, 66, -10],
  [1, 50, 36, 96, -4],
  [2, 82, 22, 110, 0],
  [3, 114, 34, 98, 5],
];
const FINGER_W = 27;

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.append(e);
  return e;
}

function buildHand(side) {
  const mirror = side === 'right';
  const svg = el('svg', { viewBox: '0 0 200 200', class: `hand ${side}` });
  const fingers = {};

  const addFinger = (id, x, y, h, tilt, isThumb) => {
    let fx = x;
    let a = tilt;
    if (mirror) {
      fx = 200 - x - FINGER_W;
      a = -tilt;
    }
    const cx = fx + FINGER_W / 2;
    // Outer group holds the tilt; inner group is free for CSS animation.
    const outer = el('g', { transform: `rotate(${a} ${cx} ${y + h})` }, svg);
    const g = el('g', { class: 'finger' }, outer);
    g.style.setProperty('--c', FINGER_COLORS[id]);
    el('rect', { class: 'body', x: fx, y, width: FINGER_W, height: h + 20, rx: FINGER_W / 2 }, g);
    el('rect', { class: 'band', x: fx + 3, y: y + 3, width: FINGER_W - 6, height: isThumb ? 18 : 22, rx: (FINGER_W - 6) / 2 }, g);
    el('rect', { class: 'nail', x: fx + 7, y: y + 5, width: FINGER_W - 14, height: 10, rx: 5 }, g);
    const label = el('text', { class: 'tip', x: cx, y: y - 8, 'text-anchor': 'middle' }, g);
    fingers[id] = { g, label };
  };

  for (const [id, x, y, h, tilt] of LEFT_FINGERS) addFinger(mirror ? 7 - id : id, x, y, h, tilt, false);
  // Palm on top of the finger bases, thumb on top of the palm.
  el('rect', { class: 'palm', x: mirror ? 200 - 18 - 130 : 18, y: 110, width: 130, height: 78, rx: 34 }, svg);
  addFinger(8, 146, 100, 60, 42, true);
  return { svg, fingers };
}

export class Keyboard {
  constructor(el) {
    this.el = el;
    this.keys = {};
    el.innerHTML = '';

    const main = document.createElement('div');
    main.className = 'kb-main';
    this.hands = { left: buildHand('left'), right: buildHand('right') };
    const keysEl = document.createElement('div');
    keysEl.className = 'kb-keys';
    main.append(this.hands.left.svg, keysEl, this.hands.right.svg);

    this.caption = document.createElement('div');
    this.caption.className = 'kb-caption';

    KEY_ROWS.forEach((row, r) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'kb-row';
      if (r === 3) rowEl.append(this.makeKey('shiftL', 'shift', 'wide', 0));
      for (const k of row) rowEl.append(this.makeKey(k, k.toUpperCase(), '', fingerFor(k)));
      if (r === 3) rowEl.append(this.makeKey('shiftR', 'shift', 'wide', 7));
      keysEl.append(rowEl);
    });
    const spaceRow = document.createElement('div');
    spaceRow.className = 'kb-row';
    spaceRow.append(this.makeKey(' ', 'space', 'space', 8));
    keysEl.append(spaceRow);
    el.append(main, this.caption);
    this.keys.f.classList.add('bump');
    this.keys.j.classList.add('bump');
  }

  makeKey(id, label, cls, finger) {
    const d = document.createElement('div');
    d.className = `key ${cls}`;
    d.textContent = label;
    d.style.setProperty('--c', FINGER_COLORS[finger]);
    this.keys[id] = d;
    return d;
  }

  /** Slide the keyboard away when there is nothing to type. */
  setVisible(on) {
    if (this.visible === on) return;
    this.visible = on;
    this.el.classList.toggle('collapsed', !on);
  }

  /** Dim keys the player has not unlocked yet. */
  setSkill(skill) {
    for (const [id, el] of Object.entries(this.keys)) {
      let ok;
      if (id === 'shiftL' || id === 'shiftR') ok = skill.features.caps;
      else if (id === ' ') ok = true;
      else if (LETTER_ORDER.includes(id)) ok = canType(skill, id);
      else ok = skill.features.punct;
      el.classList.toggle('locked', !ok);
    }
  }

  /** Light up the next keys to press, and the fingers that press them. */
  highlight(chars) {
    for (const el of Object.values(this.keys)) el.classList.remove('next');
    const fingerLabels = new Map(); // finger id -> labels shown on the fingertip
    const addFinger = (f, label) => {
      if (!fingerLabels.has(f)) fingerLabels.set(f, []);
      if (!fingerLabels.get(f).includes(label)) fingerLabels.get(f).push(label);
    };

    for (const ch of chars) {
      const k = this.keys[baseKey(ch)];
      if (k) k.classList.add('next');
      addFinger(fingerFor(ch), ch === ' ' ? '␣' : baseKey(ch).toUpperCase());
      if (needsShift(ch)) {
        const side = shiftSideFor(ch);
        this.keys[side === 'left' ? 'shiftL' : 'shiftR'].classList.add('next');
        addFinger(side === 'left' ? 0 : 7, '⇧');
      }
    }
    this.showFingers(fingerLabels);

    if (chars.length === 1) {
      const ch = chars[0];
      const name = ch === ' ' ? 'SPACE' : ch.toUpperCase();
      this.caption.textContent = `${name}: use your ${FINGER_NAMES[fingerFor(ch)]}`
        + (needsShift(ch) ? ` (hold the ${shiftSideFor(ch)} shift with your pinky)` : '');
    } else {
      this.caption.textContent = chars.length ? 'Pick a glowing key!' : '';
    }
  }

  showFingers(fingerLabels) {
    for (const hand of Object.values(this.hands)) {
      hand.svg.classList.toggle('has-active', [...fingerLabels.keys()].some((f) => hand.fingers[f]));
      for (const [id, { g, label }] of Object.entries(hand.fingers)) {
        const labels = fingerLabels.get(Number(id));
        g.classList.toggle('active', !!labels);
        label.textContent = labels ? labels.slice(0, 3).join(' ') : '';
      }
    }
  }

  press(ch, ok) {
    const k = this.keys[baseKey(ch)];
    if (!k) return;
    k.classList.add(ok ? 'press' : 'miss');
    setTimeout(() => k.classList.remove('press', 'miss'), 160);
  }
}
