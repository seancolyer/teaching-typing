# 🏛️ Letters of Olympus

A whimsical typing adventure for kids aged about 6 to 10, with an optional grown-up co-op partner.

Eris, the goddess of mischief, has scattered the alphabet across ancient Greece. You are an apprentice of Hermes. With Glaukos the owl as your guide, you rescue letters by calming muddled sheep, finding Pan's reeds, and outlasting the questions of Philosophy the goat. Along the way you can free **Sparkle the unicorn** from Eris's thorns and ride her.

## Running it

```sh
npm install      # once
npm start
```

The host prints two addresses and a QR code:

- **On this computer:** open http://localhost:3000.
- **On another computer on the same Wi-Fi:** open the `http://192.168.x.x:3000` address in Chrome or Edge.

The first time it runs, macOS asks whether Node may accept incoming connections. Click **Allow**, or the other computer can't connect.

Progress is saved on the host in `data/profiles.json`. Set `PORT=4000` to use a different port.

**Christmas:** from December 1 through January 6, the host turns on the Christmas season. Set `FESTIVE=1` or `FESTIVE=0` to force it on or off.

- **Snow:** the world is snowy, snow falls, and the trees are decorated.
- **Santa and Kevin the reindeer** visit the Agora. Santa is Saint Nicholas, a Greek bishop: Nikolaos of Myra.
- **Santa's quest:** find his 6 lost presents for a cozy scarf.
- **Grumpy Snowmen** wander Arcadia to be calmed.

Progress on the Christmas quest is kept after the season ends.

## How to play

- **Pick or create a hero.** Ticking "I'm a grown-up who already types fast" starts that hero with every letter unlocked, plus capitals, punctuation and longer sayings.
- **Choose "By myself" or "Together".**
  - *By myself* gives the player a private world.
  - *Together* puts everyone in one shared world.
- **Walking:** use the **arrow keys** or **WASD**. Hold a key to keep walking.
  - The menu (**Esc**) has an optional "Typing letters" walking mode for extra practice.
- **Interacting:** walk into a character, a sign or a sheep to talk, read or start calming it.
- **Keyboard and hands:** whenever there's something to type, an on-screen keyboard slides up with two cartoon hands. The finger to use lights up in the same colour as its keys, taps, and shows the letter on its tip. For capitals, the pinky that should hold Shift lights up too. The keyboard hides again while you walk around.
- **Sparkle the unicorn:** go north from Arcadia into the Whispering Thicket. Calm Eris's thorny tangle, then free Sparkle. After that, **R** hops on or off her, and riding is about twice as fast.
- **Dialogue:** press **Space** to continue, and type when asked.
- **Calming creatures:** type the word shown.
  - **Esc** tiptoes away.
  - **Tab** waves 👋 at other players.
- **Esc menu:** walking mode, read-aloud, sounds, and **📊 My typing progress**. That page shows per-key accuracy and speed, which is useful for parents.

## How it adapts

The adaptive logic is in `shared/skill.js` and `shared/prompts.js`.

- **Letters unlock gradually.** Everyone starts with **F** and **J**, the keys with the bumps. A new letter is rescued once every current letter is typed accurately (about 85%+) and reasonably quickly. The order spreads outward from the home row.
- **Words target weak keys.** Prompts come from a kid-safe word list filtered to the player's letters, weighted toward the keys they find hardest. When too few letters are unlocked for real words, it makes up "magic words" like `jfj`.
- **The challenge level** (0–10) controls word length. It rises when accuracy stays at 95% or above and falls when accuracy drops. It is also capped by actual typing speed, so long words only appear once the fingers are quick.

## Playing together with different skill levels

- **Each player gets their own words.** On the same sheep, a child might see `fjf` while a grown-up sees `Know thyself.`
- **Effort is measured against each player's own normal speed.** A child typing well for them calms the creature as much as an adult typing well for them.
- **Harmony bonus:** two players finishing words within 2.5 seconds of each other trigger **HARMONY! 🎶** and extra calm.
- **Joining:** when one player starts calming a creature, others on the same map get an invite and press **Enter** to help.
- **Shared credit:** everyone who helps gets quest credit.

## Project layout

```
server/    Node host: static files, WebSocket world, rooms, creatures, saving
shared/    Code used by both server and browser: maps, story, skill model, word lists
public/    Browser client (plain ES modules, no build step)
scripts/   npm run check: map, story and difficulty sanity checks
```

## Roadmap

- **Knight and Wizard roles:** the grown-up casts longer spells that shield the child or light up the next key as a hint.
- **The Olympic Games:** a race mode with a handicap. Each player's text is sized so both should finish at about the same time.
- **Chapter 2, Slopes of Olympus:** the top row of the keyboard, Hermes's errands, and Icarus.
- **Later regions:** the Banks of the Styx (bottom row), the Grotto of Pythagoras (numbers), the Acropolis (Shift and capitals), Delphi (punctuation), and the Labyrinth.
- **More to collect:** hats, pets, and a home to decorate.
