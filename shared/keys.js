// US QWERTY layout, finger assignments and the order letters are "rescued" in.

export const KEY_ROWS = [
  ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
];

// Finger ids: 0 left pinky, 1 left ring, 2 left middle, 3 left pointer,
// 4 right pointer, 5 right middle, 6 right ring, 7 right pinky, 8 thumbs.
const FINGER_KEYS = [
  "`1qaz",
  '2wsx',
  '3edc',
  '45rtfgvb',
  '67yuhjnm',
  '8ik,',
  '9ol.',
  "0-=p[];'/",
];

export const FINGER_NAMES = [
  'left pinky', 'left ring finger', 'left middle finger', 'left pointer finger',
  'right pointer finger', 'right middle finger', 'right ring finger', 'right pinky', 'thumb',
];

export const FINGER_COLORS = [
  '#f28b82', '#fbbc04', '#a8d672', '#4fc3f7',
  '#7986cb', '#ce93d8', '#f48fb1', '#ffab91', '#ffe082',
];

const SHIFTED = {
  '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0',
  _: '-', '+': '=', '{': '[', '}': ']', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/', '~': '`',
};

/** The physical key a character is typed with (lowercase / unshifted). */
export function baseKey(ch) {
  if (ch === ' ') return ' ';
  if (SHIFTED[ch]) return SHIFTED[ch];
  return ch.toLowerCase();
}

export function needsShift(ch) {
  return ch !== ' ' && (SHIFTED[ch] !== undefined || (ch !== ch.toLowerCase()));
}

export function fingerFor(ch) {
  const k = baseKey(ch);
  if (k === ' ') return 8;
  const i = FINGER_KEYS.findIndex((s) => s.includes(k));
  return i === -1 ? 8 : i;
}

/** Which shift key to use: the one on the opposite hand. */
export function shiftSideFor(ch) {
  return fingerFor(ch) <= 3 ? 'right' : 'left';
}

// The order letters are unlocked in. Starts on the home-row anchors (F and J,
// the keys with bumps) and spreads outward, roughly by how common letters are.
export const LETTER_ORDER = [
  'f', 'j', 'd', 'k', 's', 'l', 'a', 'e', 'i', 'r', 'u', 'g', 'h', 't',
  'o', 'n', 'w', 'y', 'c', 'm', 'p', 'b', 'v', 'x', 'q', 'z',
];
