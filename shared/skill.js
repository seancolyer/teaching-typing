// The per-player skill model. Lives on the client while playing and is saved
// to the host. Tracks every key's accuracy and speed, decides when a new
// letter is "rescued" (unlocked), and keeps a difficulty tier that drifts up
// or down so the player stays around 90-95% accuracy.

import { LETTER_ORDER, baseKey } from './keys.js';

const START_LETTERS = 2;
const UNLOCK_MIN_SAMPLES = 10; // per key
const UNLOCK_MIN_ACC = 0.85;
const UNLOCK_MAX_MS = 1800; // generous for small hands
const UNLOCK_MIN_SINCE = 30; // correct keystrokes since the last unlock

export function newSkill(experienced = false) {
  return {
    v: 1,
    experienced,
    unlocked: experienced ? LETTER_ORDER.length : START_LETTERS,
    sinceUnlock: 0,
    keys: {},
    wpm: experienced ? 40 : 6,
    wpmN: 0,
    tier: experienced ? 6 : 0,
    features: {
      caps: experienced,
      punct: experienced,
      phrases: experienced,
    },
    totals: { keys: 0, errors: 0, words: 0 },
  };
}

export function unlockedLetters(skill) {
  return LETTER_ORDER.slice(0, skill.unlocked);
}

export function canType(skill, ch) {
  if (ch === ' ') return skill.features.phrases;
  const k = baseKey(ch);
  if (LETTER_ORDER.includes(k)) {
    if (ch !== k && !skill.features.caps) return false;
    return LETTER_ORDER.indexOf(k) < skill.unlocked;
  }
  return skill.features.punct;
}

function ewma(old, x, n) {
  const a = Math.max(0.12, 1 / n);
  return old + (x - old) * a;
}

/**
 * Record one keystroke against the expected character.
 * ms is the time since the previous keystroke (or since the prompt appeared).
 */
export function recordKey(skill, expected, correct, ms) {
  const ch = baseKey(expected);
  const k = (skill.keys[ch] ||= { n: 0, acc: 1, ms: 0, msN: 0 });
  k.n++;
  k.acc = ewma(k.acc, correct ? 1 : 0, k.n);
  if (correct && ms != null && ms > 30 && ms < 5000) {
    k.msN++;
    k.ms = ewma(k.ms, ms, k.msN);
  }
  skill.totals.keys++;
  if (!correct) skill.totals.errors++;
  if (correct) skill.sinceUnlock++;
}

/** 0 = mastered, bigger = needs practice. Drives which letters show up more. */
export function weakness(skill, ch) {
  const k = skill.keys[baseKey(ch)];
  if (!k || k.n < 5) return 1.5;
  const slow = Math.min(2, k.msN ? k.ms / 900 : 1);
  const newest = LETTER_ORDER.indexOf(baseKey(ch)) === skill.unlocked - 1 ? 0.6 : 0;
  return (1 - k.acc) * 4 + slow * 0.6 + newest + 0.1;
}

/** Returns the newly unlocked letter, or null. */
export function checkUnlock(skill) {
  if (skill.unlocked >= LETTER_ORDER.length) return null;
  if (skill.sinceUnlock < UNLOCK_MIN_SINCE) return null;
  for (const ch of unlockedLetters(skill)) {
    const k = skill.keys[ch];
    if (!k || k.n < UNLOCK_MIN_SAMPLES || k.acc < UNLOCK_MIN_ACC) return null;
    if (k.msN >= 5 && k.ms > UNLOCK_MAX_MS) return null;
  }
  const letter = LETTER_ORDER[skill.unlocked];
  skill.unlocked++;
  skill.sinceUnlock = 0;
  return letter;
}

/**
 * Called when a word prompt is finished. Returns how strong the "spell" was
 * relative to this player's own usual speed, so a child and an adult
 * contribute equally when each plays well for them.
 */
export function finishWord(skill, { chars, errors, ms }) {
  const acc = chars / (chars + errors);
  // ms runs from the first key to the last, so it spans chars - 1 gaps.
  const wpm = (Math.max(1, chars - 1) / 5) / Math.max(ms, 250) * 60000;
  const base = Math.max(skill.wpm, 3);
  let power = Math.min(1.5, Math.max(0.75, wpm / base));
  if (acc < 0.9) power *= 0.85;
  skill.totals.words++;
  // Very short words say little about speed; don't let them move the needle.
  if (chars < 3) return { acc, wpm, power: Math.round(power * 100) / 100 };

  skill.wpmN++;
  skill.wpm = ewma(skill.wpm, Math.min(wpm, 200), skill.wpmN);

  if (acc >= 0.95 && wpm >= base * 0.9) skill.tier += 0.15;
  else if (acc < 0.8) skill.tier -= 0.6;
  else if (acc < 0.9) skill.tier -= 0.2;
  // Long words only once the fingers are actually quick: ~12 wpm unlocks
  // tier 4, ~36 wpm the top tier.
  const ceiling = 1 + skill.wpm / 4;
  skill.tier = Math.min(10, ceiling, Math.max(0, skill.tier));

  return { acc, wpm, power: Math.round(power * 100) / 100 };
}

export function lengthRange(skill, boost = 0) {
  const t = Math.min(10, skill.tier + boost);
  const min = 2 + Math.floor(t / 3);
  const max = Math.min(12, 3 + Math.ceil(t * 0.9));
  return [min, max];
}
