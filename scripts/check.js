// Sanity checks for maps, story and the adaptive typing model.
// Run with: npm run check

import { MAPS, CREATURES, NPCS, isWalkable, mapObjects } from '../shared/world.js';
import { setFestive } from '../shared/season.js';
import { newSkill, recordKey, checkUnlock, finishWord, unlockedLetters } from '../shared/skill.js';
import { makeWord, makeMoveTokens } from '../shared/prompts.js';
import { STAGES, dialogueFor, newQuests } from '../shared/story.js';
import { WORDS } from '../shared/words.js';

let failures = 0;
const fail = (msg) => {
  failures++;
  console.log('  ✗', msg);
};

setFestive(true); // check seasonal objects too
console.log('Maps');
for (const [id, map] of Object.entries(MAPS)) {
  const widths = new Set(map.tiles.map((r) => r.length));
  if (widths.size !== 1) fail(`${id}: rows have different widths ${[...widths]}`);
  if (!isWalkable(id, map.spawn.x, map.spawn.y)) fail(`${id}: spawn is not walkable`);
  const taken = new Set();
  for (const o of mapObjects(id)) {
    const k = `${o.x},${o.y}`;
    if (taken.has(k)) fail(`${id}: two objects at ${k}`);
    taken.add(k);
    if (o.kind === 'portal') {
      if (!isWalkable(id, o.x, o.y)) fail(`${id}: portal at ${o.x},${o.y} not walkable`);
      if (!MAPS[o.to]) fail(`${id}: portal to unknown map ${o.to}`);
      else if (!isWalkable(o.to, o.tx, o.ty)) fail(`${id}: portal lands on blocked tile in ${o.to}`);
    }
    if (o.kind === 'npc' && !NPCS[o.id]) fail(`${id}: unknown npc ${o.id}`);
    if ((o.kind === 'reed' || o.kind === 'present') && !isWalkable(id, o.x, o.y)) fail(`${id}: ${o.kind} ${o.id} on blocked tile`);
    // Everything interactable must have a walkable neighbour to stand on.
    const reachable = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isWalkable(id, o.x + dx, o.y + dy));
    if (!reachable) fail(`${id}: ${o.kind} ${o.id ?? ''} at ${o.x},${o.y} cannot be reached`);
  }
  for (const c of map.creatures) {
    if (!CREATURES[c.kind]) fail(`${id}: unknown creature ${c.kind}`);
    let spots = 0;
    for (let y = c.area.y0; y <= c.area.y1; y++) for (let x = c.area.x0; x <= c.area.x1; x++) if (isWalkable(id, x, y)) spots++;
    const fixed = c.area.x0 === c.area.x1 && c.area.y0 === c.area.y1; // stays put, e.g. the thorns
    if (fixed ? spots !== 1 : spots < c.count * 2) fail(`${id}: not enough room for ${c.kind}`);
  }
  console.log(`  ${id}: ${map.tiles[0].length}x${map.tiles.length}, ${map.objects.length} objects`);
}

console.log('Story');
for (let s = 0; s < STAGES.length; s++) {
  for (const npc of Object.keys(NPCS)) {
    const d = dialogueFor(npc, newQuests({ ch1: { stage: s } }), 'Test');
    if (!d.lines.length) fail(`no lines for ${npc} at stage ${s}`);
    if (!d.quest && d.next != null && d.next !== s + 1) fail(`${npc} at stage ${s} jumps to ${d.next}`);
  }
}
for (const st of [0, 1, 2]) {
  const qs = newQuests({ santa: { stage: st, presents: st === 1 ? ['a', 'b', 'c', 'd', 'e', 'f'] : [] }, sparkle: { stage: st } });
  for (const npc of ['santa', 'sparkle']) if (!dialogueFor(npc, qs, 'Test').lines.length) fail(`no lines for ${npc} at ${st}`);
}
// Sparkle must only be reachable through the thorns.
{
  const thorn = MAPS.thicket.creatures[0].area;
  const seen = new Set([`${MAPS.thicket.spawn.x},${MAPS.thicket.spawn.y}`]);
  const q = [[MAPS.thicket.spawn.x, MAPS.thicket.spawn.y]];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
      if (seen.has(k) || !isWalkable('thicket', nx, ny) || (nx === thorn.x0 && ny === thorn.y0)) continue;
      seen.add(k);
      q.push([nx, ny]);
    }
  }
  const sp = MAPS.thicket.objects.find((o) => o.id === 'sparkle');
  if ([[0, 1], [1, 0], [-1, 0], [0, -1]].some(([dx, dy]) => seen.has(`${sp.x + dx},${sp.y + dy}`))) fail('Sparkle reachable without passing the thorns');
}
console.log(`  ${STAGES.length} stages OK, Santa and Sparkle OK`);

console.log('Words');
console.log(`  ${WORDS.length} words`);

console.log('Simulated beginner (90% accurate, getting faster)');
const kid = newSkill(false);
const unlockedAt = [];
for (let i = 0; i < 1500 && kid.unlocked < 26; i++) {
  const word = makeWord(kid);
  for (const ch of word) {
    const ms = Math.max(250, 1400 - i * 1.2);
    recordKey(kid, ch, Math.random() < 0.93, ms);
  }
  finishWord(kid, { chars: word.length, errors: Math.random() < 0.3 ? 1 : 0, ms: (word.length - 1) * Math.max(250, 1400 - i) });
  const l = checkUnlock(kid);
  if (l) unlockedAt.push(`${l}@${i}`);
  if (i === 0 || i === 30 || i === 200) console.log(`  word ${i}: "${word}" tier ${kid.tier.toFixed(1)}`);
}
console.log(`  unlocks: ${unlockedAt.join(' ')}`);
console.log(`  final: ${unlockedLetters(kid).length} letters, ${kid.wpm.toFixed(0)} wpm, tier ${kid.tier.toFixed(1)}`);
if (kid.unlocked < 10) fail('beginner unlocked too few letters');

console.log('Experienced player');
const adult = newSkill(true);
const sample = Array.from({ length: 8 }, () => makeWord(adult, 1));
console.log(`  sample: ${sample.map((s) => JSON.stringify(s)).join(' ')}`);

console.log('Move tokens');
const fresh = newSkill(false);
console.log(`  2 letters, 4 dirs: ${makeMoveTokens(fresh, 4).join(' ')}`);
const tokens = makeMoveTokens(fresh, 4);
for (const a of tokens) for (const b of tokens) if (a !== b && b.startsWith(a)) fail(`token ${a} is a prefix of ${b}`);
console.log(`  26 letters, 4 dirs: ${makeMoveTokens(adult, 4).join(' ')}`);

console.log(failures ? `\n${failures} problem(s) found.` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
