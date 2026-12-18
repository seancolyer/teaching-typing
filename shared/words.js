// Kid-safe word list. The prompt generator filters this down to whatever
// letters a player has unlocked, so it deliberately includes lots of short
// words built from home-row and early letters.

const RAW = `
a as ad add adds all alas ask asks dad dads fad fall falls flask lad lads lass sad salad salads
sea see fee feel feels deal deals leaf lake lakes safe seal seals self sell sells sled sleds flea fled feed
seed seeds seek desk desks fade fake ease else leak jade eel eels elf elk lease less ladle kale seas
dee fees deed leek keel sea sale sales jake flake flakes leafs lade added asked eke
kid kids idea ideas lid lids slid side sides aid aids said fail sail sails file files fill fills like likes
life kale ski skis skid ill lie lies dial dials disk deli fields field silk sell slide slides lilies lilac
idle aisle easel jail kiddie fiddle laid
red read ride rides fire fires far jar jars dear deer rise rider ear ears real area raid fair dare slide
air fear rear reef reefs sir size seller free freed fries drier drill drills frill dark lark park
ski dread dress fresh drake rake rakes fake leader ladder rider riders field farmer
us use used sure fuss due dug rule rules fur jug jugs rug rugs sulk duke duel fuel lure ruler
egg eggs glad flag flags frog frogs fig figs dig digs gas gift gifts gold golf leg legs gear give gave
gear grade grass glue glide guide rug dog dogs fog log logs jog jogs
he she his her has had hide hides fish dish shell shells ship hug hugs huge high hill hills
hike hiker hero heroes harp harps horse horses shade shake shark sharks shelf shed hire
the cat hat that this tree trees tail tails tea teeth tile tired toad toads test treat truth
it its sit sat at eat eats tie ties tide tides tug tag fast first last list little lute
to too two toe toes hot hold old odd fox go goes good food foot fork for so soft stool
no on one nod noon nine nest note nut nuts hen ten tent fan fun sun run runs sand snail snake
win wind wins wing wings owl owls wolf wise word words work world wave waves wool swan swim
yes yell yellow you your year yard yarn toy toys say says day days way ways stay
cake car cat cats cloud clouds coin coins cool cow cows crab crown cup cups ice nice clock
me my man map maps milk mice moon mouse mud muse muses magic music mist meet more mom
pan pen pet pig pigs pie pies pipe pipes pot pond pool pop pup puppy play plays poem poems
bee bees bed bell bells big bird birds boat boats book books bus bear bread bridge brave
van vase vine vines vest voice very visit olive olives river silver seven brave cave
box fox six wax next taxi
quiz quick quiet queen quest
zoo zip zero zebra lazy fuzzy prize
apple apples garden island bubble bubbles candle castle dragon dragons feather feathers forest
giant giggle happy honey jelly kitten ladder lantern lemon lizard marble monster muffin noodle
orange parrot pebble pillow pirate planet pocket puzzle rabbit rainbow rocket shadow
sister spider squirrel story stars sunny thunder tiger tomato turtle unicorn velvet wagon
whistle window winter wizard wonder yogurt
lyre owl olive temple hero myth oracle nymph satyr laurel scroll statue column marble
harbor sandal sandals goddess island fleece golden apple meadow flock shepherd reed reeds
hermes athena apollo artemis zeus hera pan echo atlas helios nike iris
`;

export const WORDS = [...new Set(RAW.split(/\s+/).filter(Boolean))];

// Short, paraphrased sayings from Greek philosophers and Aesop's fables.
// Used as longer "spells" for experienced typists.
export const SAYINGS = [
  'Know thyself.',
  'Nothing in excess.',
  'Well begun is half done.',
  'Little by little does the trick.',
  'Slow and steady wins the race.',
  'Look before you leap.',
  'Wonder is the beginning of wisdom.',
  'No one steps in the same river twice.',
  'Eureka! I have found it!',
  'Give me a place to stand, and I will move the world.',
  'The beginning is the most important part of the work.',
  'Happiness depends upon ourselves.',
  'Even the gods love a good joke.',
  'Wisdom begins with knowing how little you know.',
  'Kindness is never wasted.',
  'United we stand, divided we fall.',
  'Stand a little out of my sunlight.',
  'The more you know, the more you know you do not know.',
  'A friend is a second self.',
  'Character is destiny.',
];
