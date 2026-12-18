// Matches keystrokes against one or more prompts and feeds the skill model.
//
// Typing stops on a mistake (no backspace needed), which is gentler for
// beginners: the wrong key just goes "boop" and you try again.

import { recordKey } from '/shared/skill.js';

export class Matcher {
  /**
   * prompts: [{ text, ...anything }]
   * opts.timeFirstKey: count the delay before the first key as key speed
   *   (true for movement tokens, false for words that need reading first).
   */
  constructor(skill, prompts, { timeFirstKey = false } = {}) {
    this.skill = skill;
    this.prompts = prompts;
    this.buffer = '';
    this.errors = 0;
    this.shownAt = performance.now();
    this.firstKeyAt = null;
    this.lastKeyAt = null;
    this.timeFirstKey = timeFirstKey;
  }

  live() {
    return this.prompts.filter((p) => p.text.startsWith(this.buffer));
  }

  /** The characters that would be correct next. */
  nextChars() {
    return [...new Set(this.live().map((p) => p.text[this.buffer.length]).filter((c) => c !== undefined))];
  }

  /**
   * Returns { ok, done, expected } where done is the completed prompt (if any).
   */
  feed(ch) {
    const now = performance.now();
    const live = this.live();
    const matches = live.filter((p) => p.text[this.buffer.length] === ch);
    const since = this.lastKeyAt != null ? now - this.lastKeyAt : this.timeFirstKey ? now - this.shownAt : null;

    if (matches.length) {
      recordKey(this.skill, ch, true, since);
      this.buffer += ch;
      this.firstKeyAt ??= now;
      this.lastKeyAt = now;
      const done = matches.find((p) => p.text === this.buffer) || null;
      return { ok: true, done, ms: now - this.firstKeyAt };
    }

    // A miss. Only blame a specific key when we know which one was meant.
    const expected = live.length === 1 || this.buffer.length > 0 ? live[0]?.text[this.buffer.length] : null;
    if (expected !== undefined && expected !== null) recordKey(this.skill, expected, false, null);
    this.errors++;
    return { ok: false, done: null, expected };
  }

  reset() {
    this.buffer = '';
  }
}

/** Render a prompt into an element with done / current / todo letters. */
export function renderPrompt(el, text, typed) {
  el.innerHTML = '';
  [...text].forEach((ch, i) => {
    const s = document.createElement('span');
    s.className = i < typed ? 'done' : i === typed ? 'cur' : 'todo';
    if (ch === ' ') s.classList.add('sp');
    s.textContent = ch === ' ' ? ' ' : ch;
    el.append(s);
  });
}

export function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}
