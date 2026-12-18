// Generates what a player has to type: words for encounters, and short
// tokens for moving around. Everything comes from the player's own skill
// model, so two players looking at the same sheep see different words.

import { WORDS, SAYINGS } from './words.js';
import { canType, weakness, unlockedLetters, lengthRange } from './skill.js';

const recent = [];

function pickWeighted(items, weightFn) {
  const weights = items.map(weightFn);
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function avgWeakness(skill, word) {
  let s = 0;
  for (const ch of word) s += weakness(skill, ch);
  return s / word.length;
}

function typeable(skill, word) {
  for (const ch of word) if (!canType(skill, ch)) return false;
  return true;
}

/** A pronounceable-ish made-up word, used when few letters are unlocked. */
function magicWord(skill, len) {
  const letters = unlockedLetters(skill);
  let w = '';
  while (w.length < len) {
    const ch = pickWeighted(letters, (c) => weakness(skill, c) ** 2 + 0.1);
    if (w.length >= 2 && w[w.length - 1] === ch && w[w.length - 2] === ch) continue;
    w += ch;
  }
  return w;
}

function remember(w) {
  recent.push(w);
  if (recent.length > 12) recent.shift();
}

/**
 * A word (or, for strong typists, a phrase) for this player to type.
 * boost makes it a bit harder, e.g. for boss creatures.
 */
export function makeWord(skill, boost = 0) {
  if (skill.features.phrases && skill.tier + boost >= 7 && Math.random() < 0.15 + boost * 0.1) {
    const options = SAYINGS.filter((s) => !recent.includes(s) && typeable(skill, s));
    if (options.length) {
      const s = options[Math.floor(Math.random() * options.length)];
      remember(s);
      return s;
    }
  }

  const [min, max] = lengthRange(skill, boost);
  let pool = WORDS.filter((w) => w.length >= min && w.length <= max && typeable(skill, w) && !recent.includes(w));
  if (pool.length < 6) {
    pool = WORDS.filter((w) => w.length >= 2 && w.length <= max + 2 && typeable(skill, w) && !recent.includes(w));
  }

  let word;
  if (pool.length < 6) {
    word = magicWord(skill, Math.max(2, Math.min(min + 1, 4)));
  } else {
    word = pickWeighted(pool, (w) => avgWeakness(skill, w) ** 2 + 0.05);
  }

  if (skill.features.phrases && skill.tier + boost >= 8 && Math.random() < 0.5) {
    // Two or three words together, for grown-ups who are flying.
    const more = pool.length >= 6 ? pickWeighted(pool, () => 1) : magicWord(skill, 3);
    word = `${word} ${more}`;
  }
  if (skill.features.caps && Math.random() < 0.25) word = word[0].toUpperCase() + word.slice(1);
  if (skill.features.punct && Math.random() < 0.2) word += ['.', '!', '?', ','][Math.floor(Math.random() * 4)];

  remember(word);
  return word;
}

/**
 * Distinct tokens for type-to-move (one per direction). Single letters when
 * enough are unlocked, otherwise two-letter combos. No token is a prefix of
 * another, so typing is never ambiguous.
 */
export function makeMoveTokens(skill, count) {
  const letters = unlockedLetters(skill);
  const out = [];
  if (letters.length >= count + 1) {
    const avail = [...letters];
    while (out.length < count) {
      const ch = pickWeighted(avail, (c) => weakness(skill, c) ** 2 + 0.15);
      out.push(ch);
      avail.splice(avail.indexOf(ch), 1);
    }
    return out;
  }
  const combos = [];
  for (const a of letters) for (const b of letters) combos.push(a + b);
  while (out.length < count && combos.length) {
    const c = pickWeighted(combos, (w) => avgWeakness(skill, w) + 0.2);
    out.push(c);
    combos.splice(combos.indexOf(c), 1);
  }
  return out;
}
