// Chapter 1: The Scattered Letters.
//
// Quest state lives on each player's profile: { stage, count, reeds: [] }.
// Dialogue lines are { who, text } and may have `type: 'fj'` to make the
// player type something before continuing, or `type: '*'` for a word picked
// from their own skill model.

export const CHAPTER1_TITLE = 'Chapter 1: The Scattered Letters';

export const STAGES = [
  { track: 'Talk to Glaukos the owl 🦉 by the fountain', target: { map: 'agora', id: 'glaukos' } },
  { track: 'Go east to Arcadia and find Pan', target: { map: 'arcadia', id: 'pan' } },
  { track: 'Calm the muddled sheep 🐑', need: 3 },
  { track: 'Tell Pan the sheep are calm', target: { map: 'arcadia', id: 'pan' } },
  { track: "Find Pan's lost reeds 🌾", need: 5 },
  { track: 'Bring the reeds back to Pan', target: { map: 'arcadia', id: 'pan' } },
  { track: 'Calm Philosophy the goat 🐐 in his pen', target: { map: 'arcadia', id: 'goat' } },
  { track: 'Return to Pan', target: { map: 'arcadia', id: 'pan' } },
  { track: 'Tell Glaukos the good news', target: { map: 'agora', id: 'glaukos' } },
  { track: 'Chapter 1 complete! The road to Olympus awaits…' },
];

export function newQuest() {
  return { stage: 0, count: 0, reeds: [] };
}

/** All quest lines a hero can have. Old saves only have ch1. */
export function newQuests(saved = {}) {
  return {
    ch1: { ...newQuest(), ...saved.ch1 },
    santa: { stage: 0, presents: [], ...saved.santa },
    sparkle: { stage: 0, ...saved.sparkle },
  };
}

export const PRESENTS_NEEDED = 6;

const G = 'glaukos';
const P = 'pan';

/**
 * Returns { lines, next, quest, reward }: afterwards, quests[quest].stage
 * becomes next (quest defaults to the main chapter, 'ch1').
 */
export function dialogueFor(npc, quests, name) {
  if (npc === 'santa') return santa(quests.santa, name);
  if (npc === 'reindeer') return reindeer();
  if (npc === 'sparkle') return sparkle(quests.sparkle, name);
  const q = quests.ch1;
  const s = q.stage;
  if (npc === 'glaukos') {
    if (s === 0) {
      return {
        next: 1,
        lines: [
          { who: G, text: `Hoo! Hoo! There you are, ${name}! Welcome, young apprentice of Hermes.` },
          { who: G, text: 'I am Glaukos, the owl of Athena. I have terrible news…' },
          { who: G, text: 'Eris, the goddess of mischief, threw a golden apple into the Library of the Muses. CRASH!' },
          { who: G, text: 'The letters of the alphabet went flying! They are scattered all over the land.' },
          { who: G, text: 'Without letters, the signs are blank, the songs have no words, and spells go fizzle.' },
          { who: G, text: 'We need a hero with quick, careful fingers. That is you!' },
          { who: G, text: 'Your fingers have homes, like birds in a nest. Find the F and J keys. Feel the little bumps?' },
          { who: G, text: 'Rest your pointer fingers on the bumps. Now type  fjfj  to show me!', type: 'fjfj' },
          { who: G, text: 'Hoo! Now the other way around. Pointer fingers stay on the bumps!', type: 'jfjf' },
          { who: G, text: 'Your thumbs rest on the long SPACE bar at the bottom. Tap it with a thumb between the letters:', type: 'fj fj fj' },
          { who: G, text: 'One more, a bit faster. Keep those fingers home!', type: 'ff jj ff jj' },
          { who: G, text: 'Perfect! Whenever you get lost, slide your pointers back to the bumps.' },
          { who: G, text: 'Pan, the wild god of Arcadia, saw letters fall into his meadow. Go east through the gate and find him!' },
        ],
      };
    }
    if (s === 8) {
      return {
        next: 9,
        lines: [
          { who: G, text: 'Hoo! Is that a laurel crown? You calmed Philosophy the goat? Nobody has EVER done that!' },
          { who: G, text: 'Thanks to you, the letters of Arcadia are safe again.' },
          { who: G, text: 'But Eris is still out there, giggling, and many more letters are lost…' },
          { who: G, text: 'Rest those fingers, hero. When you are ready, the road to Mount Olympus will open!' },
        ],
      };
    }
    if (s >= 9) {
      return { lines: [{ who: G, text: 'Hoo! Keep practicing, hero. Every letter you rescue makes you stronger!' }] };
    }
    return { lines: [{ who: G, text: 'Hoo! Pan is east, in Arcadia. Follow the path through the gate!' }] };
  }

  if (npc === 'pan') {
    if (s <= 0) {
      return { lines: [{ who: P, text: 'Oh, hello! Have you met Glaukos? That owl is looking for you, back in the Agora.' }] };
    }
    if (s === 1) {
      return {
        next: 2,
        lines: [
          { who: P, text: 'A visitor! Welcome to Arcadia! I am Pan. I play music and look after the sheep.' },
          { who: P, text: 'Well… I USED to look after the sheep. They ate the letters that fell from the sky!' },
          { who: P, text: 'Now they are all muddled. Baa-d news. Very baa-d news.' },
          { who: P, text: 'Walk up to a sheep and type the words that appear. Calm words make happy sheep!' },
          { who: P, text: 'Type a calm word now, to practice:', type: '*' },
          { who: P, text: 'Lovely! Calm three of my sheep and come back.' },
        ],
      };
    }
    if (s === 2) return { lines: [{ who: P, text: `You have calmed ${q.count} of 3 sheep. Keep going!` }] };
    if (s === 3) {
      return {
        next: 4,
        lines: [
          { who: P, text: 'Listen to them! Happy baa-ing! You are a natural shepherd.' },
          { who: P, text: 'Now, something embarrassing… a gust of mischief blew my reed pipes apart.' },
          { who: P, text: 'Five reeds 🌾 are hiding in the meadow. Could you find them? Walk up to one to pick it up.' },
        ],
      };
    }
    if (s === 4) return { lines: [{ who: P, text: `You found ${q.reeds.length} of 5 reeds. Try the corners of the meadow!` }] };
    if (s === 5) {
      return {
        next: 6,
        lines: [
          { who: P, text: 'My reeds! Let me tie them together… 🎶 Toot-toot-tweedle! It works!' },
          { who: P, text: 'One last thing. My goat, Philosophy, swallowed the biggest letter of all.' },
          { who: P, text: 'Now he will not stop asking questions. "Why is grass?" he says. WHY IS GRASS?!' },
          { who: P, text: 'He is in his pen, just north of here. Calm him down, and the letter will pop out.' },
        ],
      };
    }
    if (s === 6) return { lines: [{ who: P, text: 'Philosophy is in the pen to the north. Be brave! And do not answer his questions.' }] };
    if (s === 7) {
      return {
        next: 8,
        lines: [
          { who: P, text: 'You did it! Philosophy is asleep and dreaming about grass.' },
          { who: P, text: 'Please take this laurel crown 🌿. Every hero of Arcadia wears one.' },
          { who: P, text: 'Now hurry back to Glaukos in the Agora and tell the good news!' },
        ],
        reward: 'laurel',
      };
    }
    return { lines: [{ who: P, text: '🎶 Toot-tweedle-toot! Thank you, hero of Arcadia!' }] };
  }

  if (npc === 'echo') {
    return {
      lines: [
        { who: 'echo', text: 'I am Echo, the nymph. I can only repeat what others say… say… say…' },
        { who: 'echo', text: 'Type something for me to echo:', type: '*', echo: true },
      ],
    };
  }

  if (npc === 'diogenes') {
    const lines = [
      'Diogenes peeks out of his barrel. "You are standing in my sunlight."',
      '"I live in a barrel. It is very roomy. Mostly."',
      '"I am looking for an honest person. Are you honest? Then type more carefully than fast!"',
      '"A barrel, a cup, and a good nap. What more does anyone need?"',
    ];
    return { lines: [{ who: 'diogenes', text: lines[Math.floor(Math.random() * lines.length)] }] };
  }

  if (npc === 'socrates') {
    const lines = [
      '"I know one thing: that I know nothing. Also, I know where the fountain is."',
      '"What is typing, really? Is it fingers? Is it letters? Hmm…"',
      '"The best typists are not the fastest. They are the ones who keep practicing."',
      '"Have you seen my friend Plato? He went to find the perfect sandwich."',
    ];
    return { lines: [{ who: 'socrates', text: lines[Math.floor(Math.random() * lines.length)] }] };
  }

  return { lines: [] };
}

function santa(q, name) {
  const S = 'santa';
  if (q.stage === 0) {
    return {
      quest: 'santa',
      next: 1,
      lines: [
        { who: S, text: `Ho ho HO! Merry Christmas, ${name}!` },
        { who: S, text: 'You may call me Santa. But long, long ago, right here in Greece, people called me Nikolaos of Myra.' },
        { who: S, text: 'I came to visit my old home for the holidays… and that mischief-maker Eris spooked my reindeer!' },
        { who: S, text: 'Six presents 🎁 tumbled out of my sleigh. Three landed here in the Agora and three in Arcadia.' },
        { who: S, text: 'Could you find them for me? Type this jolly word to say yes:', type: '*' },
        { who: S, text: 'Ho ho! Splendid! The presents are shiny. Walk into one to pick it up.' },
      ],
    };
  }
  if (q.stage === 1) {
    if (q.presents.length >= PRESENTS_NEEDED) {
      return {
        quest: 'santa',
        next: 2,
        reward: 'scarf',
        lines: [
          { who: S, text: 'All six presents! Ho ho HO! You are the best helper I have had since the elves.' },
          { who: S, text: 'Every child in Greece will have a present this year, thanks to you.' },
          { who: S, text: 'Here is a little something for you: a cozy red scarf 🧣. Knitted by Mrs. Claus herself!' },
          { who: S, text: 'Type a word to say thank you:', type: '*' },
          { who: S, text: 'You are very welcome! Merry Christmas, and a happy new year!' },
        ],
      };
    }
    return { lines: [{ who: S, text: `You have found ${q.presents.length} of ${PRESENTS_NEEDED} presents. Three in the Agora, three in Arcadia. Ho ho!` }] };
  }
  const lines = [
    'Ho ho ho! The best present of all is being kind to someone.',
    'Ho ho! Did you know that in Greece, children sing carols called kalanta?',
    'Kevin keeps asking to fly. He is a very young reindeer. Ho ho!',
  ];
  return { lines: [{ who: S, text: lines[Math.floor(Math.random() * lines.length)] }] };
}

function reindeer() {
  const lines = [
    'Kevin the Reindeer nibbles your sleeve. "I am not Rudolph. I am his cousin, Kevin."',
    '"I can almost fly! Watch!" Kevin hops very slightly off the ground.',
    '"Eris jumped out and yelled BOO. I was not scared. I was… surprised."',
    'Kevin\'s nose does not glow. He tried very hard once and it got a bit pink.',
  ];
  return { lines: [{ who: 'reindeer', text: lines[Math.floor(Math.random() * lines.length)] }] };
}

function sparkle(q, name) {
  const U = 'sparkle';
  if (q.stage < 2) {
    return {
      quest: 'sparkle',
      next: 2,
      lines: [
        { who: U, text: 'Neigh… sniff… Is someone there? Oh! You got past Eris\'s thorns!' },
        { who: U, text: 'I am Sparkle, a snow unicorn from the North Pole! Santa is my next-door neighbour.' },
        { who: U, text: 'I came south to see the sunshine, but Eris trapped me in here. My snowflakes make her sneeze!' },
        { who: U, text: `Thank you, thank you, ${name}! Let's be friends. Type this friendship word:`, type: '*' },
        { who: U, text: 'Now hop on my back! I am the fastest unicorn this side of the North Pole. Whee! ❄️' },
        { who: U, text: 'Press R any time to ride me, and R again to hop off.' },
      ],
    };
  }
  return { lines: [{ who: U, text: 'Sparkle nuzzles you. ✨ Press R to ride!' }] };
}
