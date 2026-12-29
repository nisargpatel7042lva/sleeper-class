// The five kinds of murder that can happen on this train. Each has its own crime scene, method, clues and hiding places.
// Every one keeps the same promise: exactly one person has no alibi, could take the weapon, and fits the mark that was left.
// `w` is the weapon, `t` the trace, `v` the victim. Curly brackets are filled in with the victim's he, him or his.

// Who can use a place to lie about: the murderer says they were there, but somebody innocent was close enough to know better.
export const LIES = {
  wash: { claim: 'I was in the washroom the whole time.', short: 'In the washroom', at: 'in the washroom', hid: 'at the back door', spot: 'back', exposed: 'The washroom is right next to the back door. Its door was open and nobody was inside.' },
  back: { claim: 'I was standing at the back door, getting some fresh air.', short: 'At the back door', at: 'at the back door', hid: 'in the washroom', spot: 'wash', exposed: 'I could see the back door from the washroom. Nobody was standing there at all.' },
  pantry: { claim: 'I was in the pantry, looking for a candle.', short: 'In the pantry', at: 'in the pantry', hid: 'in the pantry, behind the counter', spot: 'pantry', exposed: 'I was in the pantry until the lights came back. Nobody else came in.' },
  bay2: { claim: 'I was sitting in compartment 2, waiting for the lights.', short: 'In compartment 2', at: 'in compartment 2', hid: 'on the top berth in compartment 2', spot: 'bay2', exposed: 'I was lying on the top berth in compartment 2. Nobody was sitting there.' },
};
// Where the innocent liar dropped something.
export const SPOTS = {
  back: { near: 'near the back door', look: 'Look around the back door.' }, wash: { near: 'by the washroom', look: 'Look around the washroom.' },
  pantry: { near: 'on the pantry floor', look: 'Look at the floor in the pantry.' }, bay2: { near: 'in compartment 2', look: 'Look at the floor in compartment 2.' },
};

// How the helper can prove where they were.
export const ALIBIS = {
  fuse: { title: 'The fuse box', look: 'Check the fuse box at the front of the coach.', why: 'It shows who was busy there in the dark.', icon: 'vintage_flashlight', short: 'At the fuse box with Sharma ji',
    say: 'I was at the front of the coach, holding the torch while Sharma ji changed the fuse.', text: (n) => `The fuse blew at 11:00. Sharma ji changed it, and ${n} held the torch for him until the lights came back at 11:06.` },
  tape: { title: 'The tape recorder', look: 'Listen to the tape recorder in compartment 3.', why: 'It was running in the dark. It may prove where somebody was.', icon: 'boombox', short: 'Singing into the tape recorder in compartment 3',
    say: 'I was in compartment 3. I was scared of the dark, so I sang into the tape recorder until the lights came back.', text: (n) => `The tape was running all the time. You can hear ${n} singing from 11:00 until the lights came back at 11:06, without a stop.` },
  fine: { title: 'The book of fines', look: 'Read the book of fines on Sharma ji\'s seat.', why: 'Sharma ji writes down the time of everything.', icon: 'made_fines', short: 'With Sharma ji, arguing about a fine',
    say: 'I was with Sharma ji. He wrote a fine for me, and we argued about it until the lights came back.', text: (n) => `At 11:00 Sharma ji wrote a fine for ${n}, for putting shoes on a seat. They stood in the aisle and argued until the lights came back at 11:06.` },
};

// What the victim wrote down.
export const PAPERS = {
  diary: { model: 'binder_notebook', title: 'The diary', name: 'the diary', intro: (v) => `${v.name} wrote tonight:` },
  letter: { model: 'made_letter', title: 'A letter that was never sent', name: 'the letter', intro: (v) => `${v.name} wrote to a friend tonight, but never sent the letter:` },
  telegram: { model: 'made_telegram', title: 'A telegram', name: 'the telegram', intro: (v) => `${v.name} wanted to send this telegram from the next station:` },
};

// What the innocent liar said at first, and how the witness knew better.
export const FIBS = [
  { short: (n) => `Asleep in compartment ${n}`, say: (n) => `I was asleep on my berth in compartment ${n}. I heard nothing.`, again: 'I saw nothing. I told you, I was asleep.', seen: (n, who) => `Just before the lights went out, I walked past compartment ${n}. ${who}'s berth was empty.`, title: 'An empty berth', card: (n, a, b) => `${a} saw that ${b}'s berth was empty when the lights went out. ${b} said: asleep in compartment ${n}. That was a lie.` },
  { short: (n) => `Listening to songs in compartment ${n}`, say: (n) => `I was listening to songs on my earphones in compartment ${n}. I heard nothing.`, again: 'I saw nothing. I told you, I had my earphones on.', seen: (n, who) => `I went to compartment ${n} to borrow a blanket, just before the lights went out. I called ${who}, but there was nobody there.`, title: 'Nobody answered', card: (n, a, b) => `${a} went to compartment ${n} just before the lights went out, and called ${b}. Nobody was there. ${b} said: listening to songs in compartment ${n}. That was a lie.` },
  { short: (n) => `Reading in compartment ${n}`, say: (n) => `I was reading a book in compartment ${n}. Then I waited there in the dark.`, again: 'I saw nothing. I told you, I was waiting in my compartment.', seen: (n, who) => `When the lights went out, I heard somebody get up in compartment ${n} and tiptoe away. That is where ${who} sits.`, title: 'Somebody tiptoed away', card: (n, a, b) => `${a} heard somebody leave compartment ${n} when the lights went out. ${b} sits there, and said: reading in compartment ${n}. That was a lie.` },
];
// What the two friends did in the dark.
export const TOGETHER = ['We held hands until the lights came back.', 'We told each other ghost stories until the lights came back.', 'We were sharing our dinner, and we just went on eating in the dark.', 'We were playing cards. We waited together for the light.'];
export const QUARRELS = [
  { said: 'Tomorrow everyone will know.', card: (n, v) => `Before the lights went out, ${n} heard ${v.name} say: "Tomorrow everyone will know." The answer was too quiet to hear.` },
  { said: 'I have written it all down.', card: (n, v) => `Before the lights went out, ${n} heard ${v.name} say: "I have written it all down." Somebody begged {him} to be quiet.` },
  { said: 'You have until the next station to tell the truth.', card: (n, v) => `Before the lights went out, ${n} heard ${v.name} say: "You have until the next station to tell the truth." Nobody answered.` },
];

// Old stories between the suspects: `a` tells it about `b`, and `b` has an answer to it. They make everybody look dangerous,
// and prove nothing. Who has a story with whom has nothing to do with who did it, so a story never points to the murderer.
export const TIES = [
  { title: 'Money that was never paid back', a: (a, b, v) => `${b.name} owes me a lot of money. Last week ${b.he} told me: "When ${v.name} is gone, I can pay you back."`, b: (a, b, v) => `Yes, I owe ${a.name} money, and I said that. I only meant that ${v.name} was going to move to another city.` },
  { title: 'A wedding that was cancelled', a: (a, b, v) => `My sister and a brother of ${b.name} were going to get married. ${v.name} told both families a lie, and the wedding was cancelled. ${b.name} promised that ${v.name} would be sorry for it.`, b: (a, b, v) => `Yes, I said that ${v.name} would be sorry. I was angry for my brother. But ${a.name} was even angrier than I was.` },
  { title: 'Two old friends', a: (a, b) => `${b.name} and I are old friends. But tonight ${b.he} told me: "Nobody on this train must know that we are friends." I do not know why.`, b: (a, b, v) => `It is true, we are old friends. ${v.name} did not like it when we talked to each other. That is why I wanted to keep it quiet.` },
  { title: 'One job, promised twice', a: (a, b, v) => `${v.name} promised the same good job to ${b.name} and to me. When ${b.name} heard that, ${b.he} threw a glass at the wall.`, b: (a) => `Yes, I threw a glass at a wall. ${a.name} only smiled, and said nothing at all. Which of us should you be afraid of?` },
  { title: 'The torn letter', a: (a, b, v) => `Before we got on the train, I saw ${b.name} tear up a letter from ${v.name}. ${b.His} hands were shaking.`, b: (a, b, v) => `I had asked ${v.name} for help, and the letter said no. Yes, I tore it up. But why was ${a.name} watching me?` },
  { title: 'Something to say in private', a: (a, b, v) => `At the station, ${b.name} asked me to keep everybody away from ${v.name} for five minutes tonight. I said no.`, b: (a, b, v) => `I wanted to talk to ${v.name} alone and ask for what is mine. Only talk! ${a.name} said no, so I never got the chance.` },
  { title: 'A secret that was passed on', a: (a, b, v) => `I trusted ${b.name} with a secret, and ${b.he} told it to ${v.name}. Since then I ask myself what else ${b.he} is hiding.`, b: (a, b, v) => `${v.name} made me tell it. I am still ashamed. But since then ${a.name} has had one more reason to hate ${v.name}.` },
  { title: 'Whose idea was this journey?', a: (a, b, v) => `This journey was the idea of ${b.name}. ${b.He} said to me: "On a train, ${v.name} cannot run away from us."`, b: (a, b, v) => `Yes, I said that. I wanted us all to ask ${v.name} for what is ours. But it was ${a.name} who bought the tickets.` },
  { title: 'A sudden change of mind', a: (a, b, v) => `${b.name} and I wanted to go to the police about ${v.name}. Yesterday ${b.he} suddenly said: "We do not need the police any more."`, b: (a, b, v) => `${v.name} had asked me for one more day to put everything right, so I waited. ${a.name} was furious with me. Ask ${a.him} about that.` },
  { title: 'Shouting behind a door', a: (a, b, v) => `Two days ago I heard ${b.name} and ${v.name} shouting behind a closed door. When ${b.he} came out, ${b.he} told me: "You heard nothing."`, b: (a, b, v) => `We were shouting, yes. Everybody shouted at ${v.name} sooner or later. But ${a.name} listens at doors. Ask ${a.him} why.` },
];

const HEAVY = 'was hit once on the head with something heavy';
export const STORIES = {
  // 1. In the berth, with something from the pantry shelf.
  berth: {
    at: 'in compartment 2', lies: ['wash', 'back'], alibis: ['fuse', 'tape', 'fine'],
    weapons: [
      { model: 'brass_vase_01', name: 'the brass vase', mark: 'It is dented on one side.' }, { model: 'cross_pein_hammer', name: 'the coach hammer', mark: 'The handle has been wiped clean in a hurry.' },
      { model: 'carved_wooden_elephant', name: 'the wooden elephant', mark: 'One tusk is broken.' }, { model: 'brass_pot_01', name: 'the brass pot', mark: 'The lid is bent.' },
    ],
    traces: [
      { name: 'a red wool thread', found: 'A thread of red wool is caught in {his} watch strap.', fits: 'have a red wool shawl in their bags', mine: 'Yes, the red wool shawl is mine. Nights on this train are cold.', none: 'I do not own anything made of red wool.' },
      { name: 'a blue ink stain', found: 'There is a fresh stain of blue ink on {his} collar.', fits: 'have a bottle of blue ink in their bags', mine: 'Yes, I use a fountain pen with blue ink. I write a lot of letters.', none: 'I only have a pencil. I do not use ink.' },
      { name: 'a smell of sandalwood oil', found: '{His} hands smell strongly of sandalwood oil, but {he} never used it.', fits: 'have a bottle of sandalwood oil in their bags', mine: 'Yes, I use sandalwood oil every day. Many people do.', none: 'I do not use any oil or perfume.' },
      { name: 'a brass button', found: 'A small brass button is held tightly in {his} hand.', fits: 'have a coat with brass buttons in their bags', mine: 'Yes, I have a coat with brass buttons. It is an old coat.', none: 'My clothes have only plastic buttons.' },
      { name: 'silver glitter', found: 'There is silver glitter on {his} sleeve.', fits: 'have a gift in silver glitter paper in their bags', mine: 'Yes, I am carrying a gift in silver glitter paper. It is for a wedding.', none: 'I am not carrying anything with silver glitter on it.' },
    ],
    body: (v, w, t) => `${v.name} ${HEAVY} in {his} berth, a little after 11. ${t.found} It must have come from the murderer.`, bodyMeans: 'Whose is it?',
    proof: (t) => `${t.name} was on the body.`, askTrace: (t) => `We found ${t.name} on the body. What do you know about that?`, traceTopic: 'found on the body',
    bin: { title: (w) => `In the dustbin: ${w}`, text: (w) => `Somebody threw away ${w.name} from the pantry shelf. ${w.mark} This is the murder weapon.`, means: 'Who could have taken it?', look: 'Look inside the dustbin in the pantry.', why: 'Something is missing from the pantry shelf.' },
    ran: { title: 'Running in the dark', say: 'I heard somebody run to the pantry. Then something heavy fell into the dustbin there.', card: (n) => `${n} heard somebody run to the pantry, and then something heavy fell into the dustbin there.`, means: 'Look inside that dustbin.' },
    register: { title: 'The pantry register', icon: 'made_list', text: (two) => `Everything was on the shelf at 10:30. After that, only two people came to the pantry: ${two}.`, look: 'Read the pantry register.', why: 'The weapon came from the pantry. Who went there?', did: 'went to the pantry',
      ask: 'Did you go to the pantry tonight?', topic: 'whether they went to the pantry', yes: (w) => `Yes, I went to the pantry after 10:30, but only for tea. I did not touch ${w}.`, no: () => 'I did not go to the pantry tonight.' },
    luggage: { title: (t) => `The bags: ${t}`, icon: 'vintage_suitcase', text: 'All the bags are open now.', look: (t) => `Search the bags in compartment 1 for ${t}.`, why: 'It was on the body. Whose is it?' },
  },

  // 2. Poisoned tea in the pantry. The murderer sat down and drank with the victim.
  tea: {
    at: 'in the pantry', lies: ['wash', 'back'], alibis: ['fuse', 'tape', 'fine'],
    weapons: [{ model: 'made_poison', name: 'the bottle of rat poison', mark: 'It is empty.' }, { model: 'made_poison', name: 'the bottle of weed killer', mark: 'Half of it is gone.' }, { model: 'made_poison', name: 'the bottle of sleeping syrup', mark: 'Not one drop is left.' }],
    traces: [
      { name: 'salt', found: 'The second cup is still warm, and the tea in it is salty.', fits: 'drink their tea with salt', mine: 'Yes, I put salt in my tea. My whole family does that.', none: 'Salt in tea? No. I drink mine with sugar.' },
      { name: 'black pepper', found: 'The second cup is still warm, and there is black pepper in it.', fits: 'drink their tea with black pepper', mine: 'Yes, I take black pepper in my tea. It is good for my throat.', none: 'Pepper in tea? No. I drink mine plain.' },
      { name: 'lemon', found: 'The second cup is still warm, and there is a slice of lemon in it.', fits: 'drink their tea with lemon', mine: 'Yes, I drink lemon tea. Milk is bad for my stomach.', none: 'I never take lemon. I like a lot of milk in my tea.' },
      { name: 'red chilli', found: 'The second cup is still warm, and there is red chilli in it.', fits: 'drink their tea with red chilli', mine: 'Yes, I like a little chilli in my tea. It keeps me awake.', none: 'Chilli in tea? Never. That would burn my mouth.' },
    ],
    body: (v, w, t) => `${v.name} was poisoned in the pantry, a little after 11. Two cups of tea are on the counter. {His} cup smells bitter. ${t.found} So the murderer drank tea with {him}.`, bodyMeans: 'Who drinks tea like that?',
    proof: (t) => `There was ${t.name} in the murderer's cup.`, askTrace: (t) => `There was ${t.name} in the second cup of tea. What do you know about that?`, traceTopic: 'found in the second cup of tea, or how they drink their tea',
    bin: { title: () => 'Hidden in the tea flask', text: (w) => `Somebody pushed ${w.name} into the flask on the table in compartment 2. ${w.mark} This is what killed the victim.`, means: 'It was locked in the medicine box. Who had the key?', look: 'Look inside the flask on the table in compartment 2.', why: 'The poison must be somewhere.' },
    ran: { title: 'A sound of glass', say: 'Somebody walked very fast to compartment 2. Then I heard glass knock against metal.', card: (n) => `${n} heard somebody walk fast to compartment 2, and then glass knocked against metal.`, means: 'Look inside the flask on the table there.' },
    register: { title: 'The medicine box', icon: 'medical_box', text: (two, w) => `${w.name} was locked in this box. After 10:30, Sharma ji gave the key to only two people: ${two}.`, look: 'Check the medicine box at the front of the coach.', why: 'The poison was locked in there. Who had the key?', did: 'had the key of the medicine box',
      ask: 'Did you open the medicine box tonight?', topic: 'whether they had the key of the medicine box or opened it', yes: (w) => `Yes, I had the key, but I only took a pill for my headache. I did not touch ${w}.`, no: () => 'I never asked for the key of the medicine box.' },
    luggage: { title: () => 'The tea orders', icon: 'made_list', text: 'The cook writes down how everybody likes their tea.', look: () => 'Read the tea orders on the pantry counter.', why: 'The murderer drank tea with the victim. Who drinks it like that?' },
  },

  // 3. At the open back door, with wet shoe marks on the floor.
  door: {
    at: 'by the back door', lies: ['bay2', 'pantry'], alibis: ['fuse', 'tape'],
    weapons: [{ model: 'modified_thermos', name: 'the steel flask', mark: 'It is dented on one side.' }, { model: 'cross_pein_hammer', name: 'the iron hammer', mark: 'Its handle is cracked.' }, { model: 'brass_pot_01', name: 'the brass water pot', mark: 'It has a deep dent.' }],
    traces: [
      { name: 'shoe marks with a star', found: 'Next to {him} are muddy shoe marks. There is a star in every mark.', look: 'star', fits: 'have a star under their shoes', mine: 'Yes, there is a star under my shoes. I bought them at the station market, like many people.', none: 'Look at my shoes. There is no star under them.' },
      { name: 'shoe marks with a fish', found: 'Next to {him} are muddy shoe marks. There is a small fish in every mark.', look: 'fish', fits: 'have a small fish under their shoes', mine: 'Yes, there is a fish under my shoes. It is only the sign of the shop.', none: 'Look at my shoes. There is no fish under them.' },
      { name: 'shoe marks with three stripes', found: 'Next to {him} are muddy shoe marks. There are three thick stripes in every mark.', look: 'stripes', fits: 'have three thick stripes under their shoes', mine: 'Yes, my shoes have three stripes under them. They are good in the rain.', none: 'My shoes are completely flat under. Look.' },
    ],
    body: (v, w, t) => `${v.name} ${HEAVY}, a little after 11. The back door was open. The murderer wanted to push {him} off the train, but the lights came back too soon. ${t.found}`, bodyMeans: 'Who wears shoes like that?',
    proof: (t) => `There were ${t.name} next to the body.`, askTrace: (t) => `There were ${t.name} next to the body. What do you know about that?`, traceTopic: 'seen next to the body, or what is under their shoes',
    bin: { title: (w) => `In the water can: ${w}`, text: (w) => `${w.name} is at the bottom of the water can next to the washroom. ${w.mark} This is the murder weapon.`, means: 'The murderer also needed a key to open the back door. Who asked for it?', look: 'Look inside the water can next to the washroom.', why: 'The murderer had to hide the weapon quickly.' },
    ran: { title: 'A splash', say: 'I heard a loud splash next to the washroom, as if something heavy fell into water.', card: (n) => `${n} heard a loud splash next to the washroom, as if something heavy fell into water.`, means: 'Look inside the water can there.' },
    register: { title: 'The key book', icon: 'made_list', text: (two) => `The back door is locked at night. After 10:30, only two people asked Sharma ji for the key: ${two}.`, look: 'Read the key book on Sharma ji\'s seat.', why: 'The back door is locked at night. Who had the key?', did: 'had the key of the back door',
      ask: 'Did you ask for the key of the back door?', topic: 'whether they had the key of the back door', yes: () => 'Yes, I asked for the key, because I wanted some fresh air. I gave it back after two minutes.', no: () => 'I never asked for that key. The back door is dangerous.' },
    luggage: { title: () => 'The shoe-shine box', icon: 'plastic_crate_01', text: 'The shoe-shine boy cleaned every shoe at the last station and drew what is under it.', look: () => 'Look at the shoe-shine box in compartment 4.', why: 'It may show who wears such shoes.' },
  },

  // 4. At the washbasin. The victim wrote on the mirror before dying.
  mirror: {
    at: 'at the washbasin', lies: ['bay2', 'pantry'], alibis: ['fuse', 'tape'],
    weapons: [{ model: 'brass_vase_01', name: 'the brass vase', mark: 'It is dented on one side.' }, { model: 'carved_wooden_elephant', name: 'the wooden elephant', mark: 'One tusk is broken.' }, { model: 'brass_pot_01', name: 'the brass pot', mark: 'The lid is bent.' }],
    traces: [
      { name: 'the word AGRA', found: 'AGRA', look: 'AGRA', fits: 'have a ticket to Agra', mine: 'Yes, I am going to Agra. Is that a crime now?', none: 'I am not going to Agra. Look at my ticket.' },
      { name: 'the word DELHI', found: 'DELHI', look: 'DELHI', fits: 'have a ticket to Delhi', mine: 'Yes, I am going to Delhi. So are thousands of people.', none: 'I am not going to Delhi. Look at my ticket.' },
      { name: 'the number 77', found: '77', look: '77', fits: 'have a ticket that ends with 77', mine: 'Yes, my ticket ends with 77. I did not choose that number.', none: 'My ticket does not end with 77. You can check it.' },
    ],
    body: (v, w, t) => `${v.name} ${HEAVY} at the washbasin, a little after 11. With {his} last strength {he} wrote on the mirror with soap: "${t.found}". It must point to the murderer.`, bodyMeans: 'Who does it point to?',
    proof: (t) => `${t.name} was written on the mirror.`, askTrace: (t) => `The victim wrote on the mirror: ${t.look}. What do you know about that?`, traceTopic: 'written on the mirror by the victim, or their ticket and where they are going',
    bin: { title: (w) => `In the rubbish bag: ${w}`, text: (w) => `${w.name} is in the rubbish bag by the back door. ${w.mark} This is the murder weapon. It came from the lost property box.`, means: 'Who looked in the lost property box tonight?', look: 'Search the rubbish bag by the back door.', why: 'The murderer had to hide the weapon quickly.' },
    ran: { title: 'A rubbish bag', say: 'I heard somebody run to the back door. Then the rubbish bag there made a noise.', card: (n) => `${n} heard somebody run to the back door, and then the rubbish bag there made a noise.`, means: 'Search that rubbish bag.' },
    register: { title: 'The lost property box', icon: 'cardboard_box_01', text: (two, w) => `Sharma ji keeps forgotten things in this box. ${w.name} was in it at 10:30. After that, only two people looked inside: ${two}.`, look: 'Check the lost property box at the front of the coach.', why: 'The weapon came from there. Who looked inside?', did: 'looked in the lost property box',
      ask: 'Did you look in the lost property box tonight?', topic: 'whether they looked in the lost property box', yes: (w) => `Yes, I looked in that box, because I had lost my glasses. I did not take ${w}.`, no: () => 'I have not lost anything. I did not go near that box.' },
    luggage: { title: () => 'The passenger list', icon: 'made_list', text: 'Every ticket is on this list.', look: () => 'Read the passenger list on Sharma ji\'s seat.', why: 'What the victim wrote may be on it.' },
  },

  // 5. A trap at the fuse box. It was never the lightning.
  trap: {
    at: 'under the fuse box', lies: ['wash', 'back', 'bay2'], alibis: ['tape', 'fine'],
    weapons: [{ model: 'made_wire', name: 'the copper wire', mark: 'One end is burnt black.' }, { model: 'made_wire', name: 'the long electric wire', mark: 'Its cover has melted.' }],
    traces: [
      { name: 'a note on pink paper', found: 'pink paper', look: '#f3a5c0', fits: 'have pink paper in their bags', mine: 'Yes, I have pink paper. I use it to write to my sister.', none: 'I do not have any pink paper. Search my bag.' },
      { name: 'a note on green paper', found: 'green paper', look: '#9fd3a0', fits: 'have green paper in their bags', mine: 'Yes, I have green paper. I write my shopping lists on it.', none: 'I do not have any green paper. Search my bag.' },
      { name: 'a note on yellow paper', found: 'yellow paper', look: '#f2d65c', fits: 'have yellow paper in their bags', mine: 'Yes, I have yellow paper. It was the cheapest in the shop.', none: 'I do not have any yellow paper. Search my bag.' },
    ],
    body: (v, w, t) => `${v.name} was killed by an electric shock at 11:00. It was not the lightning. Somebody had tied a wire to the fuse box. Next to {him} is a note on ${t.found}: "Come to the fuse box at 11. Come alone."`, bodyMeans: 'Who has paper like that?',
    proof: (t) => `The victim was called to the fuse box by ${t.name}.`, askTrace: (t) => `The victim had ${t.name}. What do you know about that?`, traceTopic: 'found next to the body, or whether they own such paper',
    bin: { title: (w) => `In the dustbin: ${w}`, text: (w) => `Somebody pulled ${w.name} off the fuse box and threw it into the pantry dustbin. ${w.mark} This killed the victim.`, means: 'It came from the electrician\'s tool box. Who opened that?', look: 'Look inside the dustbin in the pantry.', why: 'The wire is not at the fuse box any more.' },
    ran: { title: 'Running in the dark', say: 'I heard somebody run from the front of the coach to the pantry. Then something fell into the dustbin.', card: (n) => `${n} heard somebody run from the front of the coach to the pantry, and then something fell into the dustbin.`, means: 'Look inside that dustbin.' },
    register: { title: 'The electrician\'s tool box', icon: 'plastic_crate_01', text: (two, w) => `${w.name} was in this box at 10:30. The list on the lid says that after that, only two people opened it: ${two}.`, look: 'Check the electrician\'s tool box in compartment 4.', why: 'The wire came from there. Who opened it?', did: 'opened the electrician\'s tool box',
      ask: 'Did you open the electrician\'s tool box tonight?', topic: 'whether they opened the electrician\'s tool box', yes: (w) => `Yes, I opened it, because I needed something to fix my bag. I did not take ${w}.`, no: () => 'I know nothing about electric things. I never opened that box.' },
    luggage: { title: () => 'The bags: coloured paper', icon: 'vintage_suitcase', text: 'All the bags are open now.', look: () => 'Search the bags in compartment 1 for coloured paper.', why: 'The note was written on it. Whose paper is it?' },
  },
};
