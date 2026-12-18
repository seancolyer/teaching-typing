// Maps, NPCs, signs, portals and creatures. Shared by server and client.
//
// Tiles:  .  grass      ,  flowers    =  path      ~  water
//         #  trees      C  column     H  building  f  fence
//         r  rock       b  bridge

import { festiveOn } from './season.js';

const WALKABLE = new Set(['.', ',', '=', 'b']);

function parse(rows) {
  const w = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => r.padEnd(w, '#'));
}

export const MAPS = {
  agora: {
    name: 'The Agora',
    music: 'town',
    spawn: { x: 12, y: 8 },
    tiles: parse([
      '##########################',
      '#,,....HHHHHHHHHHH......r#',
      '#......HHHHHHHHHHH.....,.#',
      '#.C....C....==....C....C.#',
      '#...........==...........#',
      '#.HHH.......==......HHH..#',
      '#.HHH.......==......HHH..#',
      '#...........==...........#',
      '#..=======================',
      '#..=.......~~~~.......=..#',
      '#..=.......~~~~.......=..#',
      '#..=..................=..#',
      '#..====================..#',
      '#,.......#.....#.......,.#',
      '#..#...........#.....#...#',
      '#.......,..........,.....#',
      '#....#.......,.......#...#',
      '##########################',
    ]),
    objects: [
      { kind: 'npc', id: 'glaukos', x: 15, y: 11 },
      { kind: 'npc', id: 'diogenes', x: 3, y: 15 },
      { kind: 'npc', id: 'socrates', x: 19, y: 4 },
      { kind: 'sign', id: 'library', x: 12, y: 2, emoji: '📚',
        text: 'The Library of the Muses. CLOSED until the letters come home. Shh!' },
      { kind: 'sign', id: 'olympus', x: 24, y: 1, emoji: '⛰️',
        text: 'The road to Mount Olympus is buried under fallen letters. (Coming soon!)' },
      { kind: 'sign', id: 'east', x: 23, y: 7, emoji: '🪧',
        text: 'East → Arcadia, home of Pan and his sheep.' },
      { kind: 'portal', x: 25, y: 8, to: 'arcadia', tx: 1, ty: 9 },
      // Christmas (only while the season is on)
      { kind: 'npc', id: 'santa', x: 10, y: 11, festive: true },
      { kind: 'npc', id: 'reindeer', x: 8, y: 11, festive: true },
      { kind: 'sign', id: 'xmastree', x: 12, y: 13, emoji: '🎄', size: 1.1, festive: true,
        text: 'The Agora Christmas tree, hung with golden letters. A note says: "Merry Christmas! — N."' },
      { kind: 'present', id: 'gift1', x: 1, y: 13, festive: true },
      { kind: 'present', id: 'gift2', x: 24, y: 15, festive: true },
      { kind: 'present', id: 'gift3', x: 20, y: 2, festive: true },
    ],
    creatures: [],
  },

  arcadia: {
    name: 'Arcadia',
    music: 'meadow',
    spawn: { x: 1, y: 9 },
    tiles: parse([
      '##############=###############',
      '#..,....#####......~~~~~.....#',
      '#.....,..###..,....~~~~~...,.#',
      '#............................#',
      '#..fffffff.......,...........#',
      '#..f.....f..........rr.......#',
      '#..f.....f.....,....rr....,..#',
      '#..ffff.ff...................#',
      '#............,..........,....#',
      '======.......................#',
      '#....=.......,......~~~......#',
      '#....=..............~~~......#',
      '#....=.....#..,..............#',
      '#....======.......,..........#',
      '#..........=....#............#',
      '#...,......=........,...##...#',
      '#..........=.........,..##...#',
      '#..rr......=.....,...........#',
      '#..rr.............~~~........#',
      '##############################',
    ]),
    objects: [
      { kind: 'portal', x: 0, y: 9, to: 'agora', tx: 24, ty: 8 },
      { kind: 'npc', id: 'pan', x: 8, y: 10 },
      { kind: 'npc', id: 'echo', x: 26, y: 3 },
      { kind: 'sign', id: 'pen', x: 10, y: 7, emoji: '🪧',
        text: 'Goat pen. Resident: Philosophy. Do NOT ask him why the sky is blue.' },
      { kind: 'reed', id: 'reed1', x: 2, y: 2 },
      { kind: 'reed', id: 'reed2', x: 15, y: 8 },
      { kind: 'reed', id: 'reed3', x: 27, y: 17 },
      { kind: 'reed', id: 'reed4', x: 23, y: 4 },
      { kind: 'reed', id: 'reed5', x: 9, y: 16 },
      { kind: 'portal', x: 14, y: 0, to: 'thicket', tx: 6, ty: 8 },
      { kind: 'sign', id: 'thicket', x: 15, y: 1, emoji: '🪧',
        text: 'North → The Whispering Thicket. You hear a tiny, sparkly sniffle coming from inside…' },
      { kind: 'present', id: 'gift4', x: 27, y: 9, festive: true },
      { kind: 'present', id: 'gift5', x: 6, y: 17, festive: true },
      { kind: 'present', id: 'gift6', x: 17, y: 2, festive: true },
    ],
    creatures: [
      { kind: 'sheep', count: 4, area: { x0: 12, y0: 2, x1: 28, y1: 18 } },
      { kind: 'goat', count: 1, area: { x0: 4, y0: 5, x1: 8, y1: 6 } },
      { kind: 'snowman', count: 2, area: { x0: 12, y0: 2, x1: 28, y1: 18 }, festive: true },
    ],
  },

  thicket: {
    name: 'The Whispering Thicket',
    spawn: { x: 6, y: 8 },
    tiles: parse([
      '##############',
      '#..,.......,.#',
      '#..########..#',
      '#..#......#..#',
      '#..#......#..#',
      '#..###.####..#',
      '#............#',
      '#.,........,.#',
      '#.....==.....#',
      '######==######',
    ]),
    objects: [
      { kind: 'portal', x: 6, y: 9, to: 'arcadia', tx: 14, ty: 1 },
      { kind: 'portal', x: 7, y: 9, to: 'arcadia', tx: 14, ty: 1, label: false },
      { kind: 'npc', id: 'sparkle', x: 6, y: 3 },
    ],
    creatures: [
      { kind: 'thorns', count: 1, area: { x0: 6, y0: 5, x1: 6, y1: 5 } },
    ],
  },
};

export const CREATURES = {
  sheep: {
    emoji: '🐑',
    name: 'Muddled Sheep',
    hp: 3,
    respawnMs: 20000,
    hide: true,
    quips: [
      'Baaa? Baa-ffled!', 'It hiccups out a letter: "hic-K!"', 'The sheep looks very confused.',
      'Baa-d day. Very baa-d day.', 'It is chewing on a letter like gum.', 'Ba... ba... BAAA!',
    ],
  },
  goat: {
    emoji: '🐐',
    name: 'Philosophy the Goat',
    hp: 7,
    boost: 1.5,
    respawnMs: 25000,
    hide: false,
    quips: [
      '"Is a sheep just a cloud with legs?"', '"If I eat a letter, do I become a word?"',
      '"Why is grass?"', '"Can you step in the same puddle twice?"',
      '"What if the moon is just a very far-away cheese?"', '"Am I a goat, or do I just think I am?"',
      '"Who taught the owls to say who?"',
    ],
  },
  thorns: {
    emoji: '🌵',
    name: "Eris's Thorny Tangle",
    hp: 5,
    respawnMs: 90000,
    hide: true,
    quips: [
      'The thorns rustle grumpily.', 'A thorn says: "Nope. Nobody gets through."',
      'Snip! Snap! A few vines let go.', 'You hear Sparkle sniffle behind the thorns.',
      'The tangle giggles in Eris\'s voice: "Tee-hee!"',
    ],
  },
  snowman: {
    emoji: '⛄',
    name: 'Grumpy Snowman',
    hp: 3,
    respawnMs: 20000,
    hide: true,
    quips: [
      '"Brrr! Who took my carrot?"', '"I am NOT melting. I am just… sweating."',
      '"Bah, hum-snow-bug!"', '"Do you want to build a… no. No I do not."',
      'The snowman sneezes a little snowflake.',
    ],
  },
};

export const NPCS = {
  glaukos: { name: 'Glaukos', emoji: '🦉' },
  pan: { name: 'Pan', emoji: '🧑‍🌾' },
  echo: { name: 'Echo', emoji: '🧚' },
  diogenes: { name: 'Diogenes', emoji: '🛢️' },
  socrates: { name: 'Socrates', emoji: '🧔' },
  sparkle: { name: 'Sparkle', emoji: '🦄' },
  santa: { name: 'Santa', title: 'Santa (Nikolaos of Myra)', emoji: '🎅' },
  reindeer: { name: 'Kevin', title: 'Kevin the Reindeer', emoji: '🦌' },
};

export const AVATARS = ['🦊', '🦁', '🐢', '🐬', '🦄', '🐸', '🐼', '🐙', '🦖', '🐝', '🦅', '🐱'];

export function tileAt(map, x, y) {
  const row = MAPS[map].tiles[y];
  return row ? row[x] ?? '#' : '#';
}

export function isWalkable(map, x, y) {
  return WALKABLE.has(tileAt(map, x, y));
}

/** Objects that exist right now (seasonal ones only during their season). */
export function mapObjects(map) {
  const on = festiveOn();
  return MAPS[map].objects.filter((o) => !o.festive || on);
}

export function mapCreatures(map) {
  const on = festiveOn();
  return MAPS[map].creatures.filter((c) => !c.festive || on);
}

export function objectAt(map, x, y) {
  return mapObjects(map).find((o) => o.x === x && o.y === y) || null;
}
