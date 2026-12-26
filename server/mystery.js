// Builds a new murder for every ride.
// The solution (who was where, who could take the weapon, who left the trace) is worked out here in code,
// so a case can always be solved. Sarvam then writes the people and their reasons around it.
import { randomInt } from 'node:crypto';

export const pick = (list) => list[randomInt(list.length)];
export function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = randomInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// The people. `model` is a file in public/models/people. Their names come from their home state, unless they have their own.
const SUSPECTS = [
  { model: 'Female_Adult_06', gender: 'female', look: 'a woman of 35 in a green kurta and white dupatta', names: ['Noor', 'Salma', 'Farida'] },
  { model: 'Female_Adult_03', gender: 'female', look: 'a woman of 27 in a purple kurti' },
  { model: 'Female_Adult_09', gender: 'female', look: 'a woman of 45 in a brown cardigan' },
  { model: 'Business_Female_04', gender: 'female', look: 'a woman of 38 in a smart black suit' },
  { model: 'Medical_Female_02', gender: 'female', look: 'a woman of 34 in a white doctor\'s coat', job: 'doctor' },
  { model: 'Male_Adult_15', gender: 'male', look: 'a man of 36 in a white kurta and cap', names: ['Imran', 'Yusuf', 'Kabir'] },
  { model: 'Male_Adult_17', gender: 'male', look: 'a man of 25 in a sports jacket' },
  { model: 'Male_Adult_05', gender: 'male', look: 'a man of 58 with a grey beard and a travel vest' },
  { model: 'Male_Adult_07', gender: 'male', look: 'a man of 42 in a grey jacket' },
  { model: 'Business_Male_06', gender: 'male', look: 'a man of 33 in a white shirt' },
  { model: 'Medical_Male_01', gender: 'male', look: 'a man of 40 in a white doctor\'s coat', job: 'doctor' },
  { model: 'Police_Male_01', gender: 'male', look: 'a man of 44 in a blue constable\'s uniform', job: 'constable' },
];
// Every passenger comes from a different state and speaks its language. The detective needs an interpreter.
const HOMES = {
  'hi-IN': { state: 'Uttar Pradesh', female: ['Sudha', 'Poonam', 'Rekha'], male: ['Ramesh', 'Dinesh', 'Suresh'], family: ['Yadav', 'Verma', 'Mishra'] },
  'gu-IN': { state: 'Gujarat', female: ['Hetal', 'Kinjal', 'Komal'], male: ['Bhavesh', 'Jignesh', 'Chirag'], family: ['Patel', 'Shah', 'Desai'] },
  'ta-IN': { state: 'Tamil Nadu', female: ['Meenakshi', 'Kavitha', 'Selvi'], male: ['Murugan', 'Senthil', 'Karthik'], family: ['Iyer', 'Raman', 'Selvam'] },
  'bn-IN': { state: 'West Bengal', female: ['Mou', 'Shreya', 'Rupa'], male: ['Subho', 'Tapan', 'Anirban'], family: ['Bose', 'Sen', 'Ghosh'] },
  'mr-IN': { state: 'Maharashtra', female: ['Sayali', 'Vaishali', 'Manjiri'], male: ['Nilesh', 'Tushar', 'Prasad'], family: ['Pawar', 'Joshi', 'Kulkarni'] },
  'te-IN': { state: 'Telangana', female: ['Lavanya', 'Swathi', 'Padma'], male: ['Srinu', 'Naveen', 'Raju'], family: ['Reddy', 'Rao', 'Naidu'] },
  'kn-IN': { state: 'Karnataka', female: ['Chaitra', 'Bhavya', 'Shilpa'], male: ['Manju', 'Girish', 'Basava'], family: ['Gowda', 'Hegde', 'Shetty'] },
  'ml-IN': { state: 'Kerala', female: ['Anju', 'Sindhu', 'Lekha'], male: ['Unni', 'Biju', 'Vishnu'], family: ['Menon', 'Nair', 'Pillai'] },
  'pa-IN': { state: 'Punjab', female: ['Harpreet', 'Simran', 'Jasleen'], male: ['Gurdeep', 'Harjit', 'Balwant'], family: ['Gill', 'Sandhu', 'Dhillon'] },
  'od-IN': { state: 'Odisha', female: ['Sasmita', 'Lopa', 'Itishree'], male: ['Bikash', 'Debasis', 'Sushant'], family: ['Das', 'Mohanty', 'Panda'] },
};
const TITLES = { doctor: 'Dr', constable: 'Constable' };
const VICTIMS = [
  { model: 'Male_Adult_03', gender: 'male', look: 'an old man in a tweed coat', names: ['Seth Dhaniram', 'Seth Gokuldas', 'Seth Girdhari'] },
  { model: 'Business_Male_04', gender: 'male', look: 'a bald man of 60 in a waistcoat', names: ['Mr Malhotra', 'Mr Saxena', 'Mr Khanna'] },
  { model: 'Male_Adult_14', gender: 'male', look: 'a man of 55 in a grey shirt', names: ['Thakur Vikram', 'Lala Hariram', 'Babu Shyamlal'] },
  { model: 'Female_Adult_02', gender: 'female', look: 'a rich woman of 50 in white', names: ['Madam Mohini', 'Madam Rukmini', 'Madam Devika'] },
];
export const DETECTIVES = {
  female: ['Female_Adult_05', 'Female_Adult_08', 'Female_Adult_07', 'Female_Adult_05'],
  male: ['Male_Adult_02', 'Male_Adult_08', 'Male_Adult_02', 'Male_Adult_08'],
};
export const TTE = { id: 'tte', name: 'Sharma ji', model: 'Pilot_Male_02', role: 'The ticket examiner' };

// Everything on the pantry shelf. One of them is missing.
const WEAPONS = [
  { model: 'brass_vase_01', name: 'the brass vase', cause: 'was hit once on the head with something heavy', mark: 'It is dented on one side.' },
  { model: 'cross_pein_hammer', name: 'the coach hammer', cause: 'was hit once on the head with something heavy', mark: 'The handle has been wiped clean in a hurry.' },
  { model: 'carved_wooden_elephant', name: 'the wooden elephant', cause: 'was hit once on the head with something heavy', mark: 'One tusk is broken.' },
  { model: 'brass_pot_01', name: 'the brass pot', cause: 'was hit once on the head with something heavy', mark: 'The lid is bent.' },
  { model: 'modified_thermos', name: 'the steel flask', cause: 'was poisoned: the lips are blue and there is spilled tea', mark: 'The tea left inside smells of bitter almonds.' },
];

// Left on the body. Two passengers could have left it: the murderer and somebody innocent.
const TRACES = [
  { name: 'a red wool thread', found: 'A thread of red wool is caught in {his} watch strap.', owners: 'Only two bags have a red wool shawl in them', mine: 'Yes, the red wool shawl is mine. Nights on this train are cold.', none: 'I do not own anything made of red wool.' },
  { name: 'a blue ink stain', found: 'There is a fresh stain of blue ink on {his} collar.', owners: 'Only two bags have a bottle of blue ink in them', mine: 'Yes, I use a fountain pen with blue ink. I write a lot of letters.', none: 'I only have a pencil. I do not use ink.' },
  { name: 'a smell of sandalwood oil', found: '{His} hands smell strongly of sandalwood oil, but {he} never used it.', owners: 'Only two bags have a bottle of sandalwood oil in them', mine: 'Yes, I use sandalwood oil every day. Many people do.', none: 'I do not use any oil or perfume.' },
  { name: 'a brass button', found: 'A small brass button is held tightly in {his} hand.', owners: 'Only two bags have a coat with brass buttons in them', mine: 'Yes, I have a coat with brass buttons. It is an old coat.', none: 'My clothes have only plastic buttons.' },
  { name: 'silver glitter', found: 'There is silver glitter on {his} sleeve.', owners: 'Only two bags have gifts wrapped in silver glitter paper', mine: 'Yes, I am carrying a gift in silver glitter paper. It is for a wedding.', none: 'I am not carrying anything with silver glitter on it.' },
  { name: 'peanut skins', found: 'Red skins of masala peanuts have fallen on {his} blanket, but {he} hated peanuts.', owners: 'Only two bags have a packet of masala peanuts in them', mine: 'Yes, I was eating masala peanuts all evening. So what?', none: 'I have not eaten any peanuts tonight.' },
];

// Why an innocent person lied about where they were.
const SECRETS = [
  { model: 'cigarette_pack', name: 'a cigarette packet', admit: 'I was smoking. It is not allowed on the train, so I lied.' },
  { model: 'cassette_player', name: 'a small tape recorder', admit: 'I was secretly recording a love song for somebody. I was too shy to say it.' },
  { model: 'vintage_pocket_watch', name: 'an old pocket watch', admit: 'I had found that watch on the platform and kept it. I was hiding it, so I lied.' },
  { model: 'fishermans_hat', name: 'a hat', admit: 'I was hiding from the ticket examiner. I do not have a ticket, so I lied.' },
  { model: 'bananas', name: 'a bunch of bananas', admit: 'I was secretly eating bananas. I had told everyone that I was fasting, so I lied.' },
];

// The murderer names a place. The person who lied was close enough to see that nobody was there.
const LIES = [
  { claim: 'I was in the washroom the whole time.', short: 'In the washroom', place: 'the washroom', hid: 'at the back door', spot: 'door', exposed: 'The washroom is right next to the back door. Its door was open and nobody was inside.' },
  { claim: 'I was standing at the back door, getting some fresh air.', short: 'At the back door', place: 'the back door', hid: 'in the washroom', spot: 'basin', exposed: 'I could see the back door from the washroom. Nobody was standing there at all.' },
];

// Used when Sarvam cannot write the story in time.
const THEMES = [
  {
    title: 'The Last Mithai', who: 'the owner of a famous sweet shop', nature: 'rich, greedy and rude to everyone',
    people: [
      { role: 'a cook in the sweet shop', tie: 'I have cooked in that shop for twenty years.', motive: 'My recipe made the shop famous, and I was never paid for it.' },
      { role: 'a business partner', tie: 'We ran the shop together.', motive: 'I put all my savings into the shop and never saw the money again.' },
      { role: 'a family relative', tie: 'We are from the same family.', motive: 'I was removed from the family will last week.' },
      { role: 'the shop accountant', tie: 'I wrote the accounts of the shop.', motive: 'I was blamed for money that I did not take.' },
      { role: 'the owner of a rival shop', tie: 'Our shops are on the same street.', motive: 'My shop is closing because of false stories about dirty sweets.' },
    ],
    truth: 'was stealing money from the shop and was going to be handed to the police', diary: 'I have found out who takes money from my shop. Tomorrow I will tell the police.',
  },
  {
    title: 'The Song That Stopped', who: 'a famous singer', nature: 'charming on stage and cruel behind it',
    people: [
      { role: 'a songwriter', tie: 'I wrote the songs.', motive: 'My best song was sold without my name on it.' },
      { role: 'a tabla player', tie: 'We played together for ten years.', motive: 'I was thrown out of the band yesterday.' },
      { role: 'a music teacher', tie: 'I was the first teacher.', motive: 'I was called a liar on television.' },
      { role: 'the manager', tie: 'I arranged all the concerts.', motive: 'I was going to lose my job at the next station.' },
      { role: 'a devoted fan', tie: 'I have been to every concert.', motive: 'My letter was read out as a joke in front of a crowd.' },
    ],
    truth: 'had copied another artist\'s song and was going to be exposed', diary: 'I know who stole that song. Tomorrow the whole country will know it too.',
  },
  {
    title: 'The House on the Hill', who: 'a landlord with many houses', nature: 'polite in public and heartless about rent',
    people: [
      { role: 'a tenant', tie: 'I live in one of the houses.', motive: 'My family was told to leave the house in two days.' },
      { role: 'a builder', tie: 'I built three of the houses.', motive: 'I have not been paid for a whole year of work.' },
      { role: 'a school teacher', tie: 'My school rents a building.', motive: 'The school is being closed to build a hotel.' },
      { role: 'a lawyer', tie: 'I look after the property papers.', motive: 'I was going to be blamed for a false paper.' },
      { role: 'a neighbour', tie: 'Our houses share a wall.', motive: 'Half of my garden was taken from me.' },
    ],
    truth: 'had signed false property papers and was about to be caught', diary: 'The papers are false, and I know who signed them. Tomorrow I will take them to the court.',
  },
];
const JOBS = {
  doctor: { role: 'a doctor', tie: 'I was the family doctor.', motive: 'I was going to be blamed in public for a wrong treatment.' },
  constable: { role: 'a railway constable', tie: 'We met many times because of old police complaints.', motive: 'A false complaint was going to cost me my job.' },
};
const MANNERS = ['nervous, speaks in short bursts', 'proud and easily offended', 'calm and very polite', 'chatty and dramatic', 'tired and grumpy', 'warm, with dry humour'];

const pronouns = (gender) => (gender === 'female' ? { he: 'she', his: 'her', him: 'her', His: 'Her', He: 'She' } : { he: 'he', his: 'his', him: 'him', His: 'His', He: 'He' });
const fill = (text, words) => text.replace(/\{(\w+)\}/g, (_, k) => words[k]);

export function plot() {
  const cast = []; const homes = shuffle(Object.keys(HOMES));
  for (const s of shuffle(SUSPECTS)) {
    if (cast.length === 5) break;
    if (cast.filter((c) => c.gender === s.gender).length === 3 || (s.job && cast.some((c) => c.job))) continue;
    const lang = homes.pop(); const home = HOMES[lang];
    cast.push({ ...s, lang, home: home.state, name: s.job ? `${TITLES[s.job]} ${pick(home.family)}` : pick(s.names ?? home[s.gender]) });
  }
  const seats = shuffle(['1a', '1b', '3a', '3b', '4a', '4b']);
  const manners = shuffle(MANNERS);
  cast.forEach((s, i) => { s.id = `s${i + 1}`; s.seat = seats[i]; s.bay = Number(seats[i][0]); s.manner = manners[i]; });

  // killer; liar (innocent, but lied); pair (were together); helper (was with the ticket examiner)
  const [killer, liar, ...safe] = shuffle(cast);
  const [one, two, helper] = safe;
  const [weaponToo, traceToo] = shuffle(safe);
  const v = pick(VICTIMS);
  const victim = { ...v, name: pick(v.names), ...pronouns(v.gender) };
  const weapon = pick(WEAPONS);
  const trace = pick(TRACES);
  const secret = pick(SECRETS);
  const lie = pick(LIES);
  const c = {
    victim, suspects: cast, weapon, trace, secret, lie, shelf: WEAPONS.map((w) => w.model),
    killer: killer.id, liar: liar.id, pair: [one.id, two.id], helper: helper.id,
    could: { weapon: [killer.id, weaponToo.id], trace: [killer.id, traceToo.id], place: [killer.id, liar.id] },
  };
  c.person = (id) => cast.find((s) => s.id === id);
  applyTheme(c, pick(THEMES));
  return c;
}

function applyTheme(c, theme) {
  c.title = theme.title;
  c.victim.who = theme.who; c.victim.nature = theme.nature;
  const people = shuffle(theme.people);
  c.suspects.forEach((s, i) => Object.assign(s, JOBS[s.job] ?? people[i]));
  c.truth = theme.truth; c.diary = theme.diary;
}

// ---- the story, written by Sarvam ----

const WORLDS = ['a travelling circus', 'a village cricket club', 'a kite factory', 'a long-running TV serial', 'a wedding brass band', 'a spice market', 'a chess school', 'a film studio', 'a royal palace turned into a hotel', 'a pickle company', 'a tea garden', 'a kabaddi team', 'a magic show', 'a sari shop', 'a radio station', 'a science museum', 'a mango orchard', 'a dance school', 'a newspaper office', 'a toy factory', 'a cooking show', 'a jewellery shop', 'a puppet theatre', 'a wrestling school', 'a perfume maker', 'a lottery company'];

export function storyRequest(c) {
  const system = `You write murder mysteries set in India, in the style of an old Hindi film. You reply with JSON only. Use very simple English: short, correct, complete sentences and common words. No idioms, no brackets. Family friendly: no sex, no drugs, no religion, no caste, no politics, no real people.`;
  const example = {
    title: 'The Song That Stopped', who: 'a famous singer with a golden voice', nature: 'charming on stage and cruel behind it',
    suspects: [
      { role: 'a songwriter', tie: 'I wrote songs for ten years for that voice.', motive: 'My best song was sold without my name on it, and I got nothing.' },
      { role: 'a tabla player', tie: 'We played together at every concert.', motive: 'I was thrown out of the band one day before the big tour.' },
      { role: 'a music teacher', tie: 'I was the first teacher.', motive: 'I was called a liar on television, and all my students left.' },
      { role: 'the concert manager', tie: 'I arranged every show.', motive: 'I lost my house because my fees were never paid.' },
      { role: 'the owner of a recording studio', tie: 'All the records were made in my studio.', motive: 'My studio is closing because a contract was torn up.' },
    ],
    truth: 'had secretly sold copied records and was about to be reported to the police',
    diary: 'Somebody close to me is selling copies of my records. I have the proof in my bag, and tomorrow the police will have it too.',
  };
  const user = `Example of a good answer, for a story about a singer:
${JSON.stringify(example)}

Now write a new one. The story world is: ${pick(WORLDS)}.
The victim: ${c.victim.name}, ${c.victim.look}.
The five suspects, in this order:
${c.suspects.map((s, i) => `${i + 1}. ${s.name}, ${s.look}${s.id === c.killer ? ' (the murderer)' : ''}`).join('\n')}

Rules:
- "who" is the position of the victim in that world, like "the owner of a famous dance school". No name, no age, no clothes.
- "nature" shows why people disliked the victim.
- "role" is a real job in that world that fits how the person looks. All five are different, and each starts with "a", "an" or "the". Do not describe clothes or looks. Somebody in a doctor's coat is a doctor. Somebody in a constable's uniform is a constable.
- "motive" is a serious wrong that would make anybody angry: a stolen idea, lost savings, a lost job, a broken promise, a ruined name. It is different for each person.
- "truth" is the secret crime of the murderer, which the victim had discovered. It starts with "had" or "was" and fits the job of the murderer.
- "diary" is written by the victim about that same secret crime. It says "somebody", and never he, she, a name or a job.
- Never mention a train, a time, a weapon, a murder or another suspect.
Reply with the JSON only, in the same shape as the example.`;
  return { system, user };
}

const MENTIONS = /\b(train|compartment|berth|washroom|pantry|murder(er|ed)?|killed|alibi|o'clock|\d+ ?[ap]m)\b/i;

// Puts Sarvam's story on the case, or returns false and leaves the case as it was.
export function applyStory(c, raw) {
  let s;
  try { s = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch { return false; }
  const ok = (text, max) => typeof text === 'string' && text.trim().length > 3 && text.length <= max && /^[\x20-\x7e\u2018-\u201d\u2013\u2014]+$/.test(text);
  if (!ok(s.title, 60) || !ok(s.who, 130) || !ok(s.nature, 130) || !ok(s.truth, 200) || !ok(s.diary, 260)) return false;
  if (!Array.isArray(s.suspects) || s.suspects.length !== 5) return false;
  const names = c.suspects.map((p) => p.name.replace(/^(Dr|Constable) /, ''));
  if (c.victim.name.split(' ').some((part) => s.who.includes(part)) || /\d|\b(coat|shirt|kurta|bald)\b/i.test(s.who)) return false;
  const uniform = { doctor: /doctor|physician|surgeon/i, constable: /constable|police/i };
  if (c.suspects.some((p, i) => p.job && !uniform[p.job].test(s.suspects[i]?.role ?? ''))) return false;
  for (const p of s.suspects) {
    if (!ok(p?.role, 80) || !ok(p.tie, 200) || !ok(p.motive, 220)) return false;
    if (MENTIONS.test(`${p.role} ${p.tie} ${p.motive}`)) return false;
  }
  if (new Set(s.suspects.map((p) => p.role.toLowerCase())).size !== 5) return false;
  if (names.some((n) => s.diary.includes(n)) || /\b(he|she|his|her|him)\b/i.test(s.diary)) return false;
  if (!/^(the murderer )?(had|was|were|has) /i.test(s.truth.trim())) return false;
  const end = (t) => (/[.!?]["']?$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
  const low = (t) => {
    const x = t.trim().replace(/\.$/, '');
    if (/^(a|an|the) /i.test(x)) return x[0].toLowerCase() + x.slice(1);
    return `${/^[aeiou]/i.test(x) ? 'an' : 'a'} ${x[0].toLowerCase()}${x.slice(1)}`;
  };
  c.title = s.title.trim().replace(/\.$/, '');
  c.victim.who = low(s.who); c.victim.nature = s.nature.trim().replace(/\.$/, '');
  c.suspects.forEach((p, i) => { p.role = low(s.suspects[i].role); p.tie = end(s.suspects[i].tie); p.motive = end(s.suspects[i].motive); });
  c.truth = s.truth.trim().replace(/\.$/, '').replace(/^the murderer /i, '');
  c.truth = c.truth[0].toLowerCase() + c.truth.slice(1);
  c.diary = end(s.diary);
  c.written = true;
  return true;
}

// ---- things to look at ----

export const THINGS = ['body', 'diary', 'bin', 'register', 'luggage', 'fuse', 'secret'];

// Each clue: what the card says, and what it proves on the board.
export function clueCards(c) {
  const n = (id) => c.person(id).name;
  const two = (ids) => { const [a, b] = c.suspects.filter((s) => ids.includes(s.id)); return `${a.name} and ${b.name}`; };
  const v = c.victim; const w = c.weapon; const liar = n(c.liar);
  // `means` helps the player to think. `about` is the people to ask next, always in the order they sit, so that it gives nothing away.
  const seated = (ids) => c.suspects.map((s) => s.id).filter((id) => ids.includes(id));
  const cards = {
    body: { title: 'The body', text: `${v.name} ${w.cause}, a little after 11. ${fill(c.trace.found, v)} It must have come from the murderer.`, means: 'Whose is it? The bags in compartment 1 may tell you.', icon: 'body' },
    diary: { title: 'The diary', text: `${v.name} wrote tonight: "${c.diary}"`, means: 'So the murderer had a secret to hide.', icon: 'binder_notebook' },
    bin: { title: `In the dustbin: ${w.name.replace(/^the /, '')}`, text: `Somebody threw away ${w.name} from the pantry shelf. ${w.mark} This is the murder weapon.`, means: 'The pantry register shows who could have taken it.', icon: w.model },
    register: { title: 'The pantry register', text: `Everything was on the shelf at 10:30. After that, only two people came to the pantry: ${two(c.could.weapon)}.`, means: 'The murderer is one of these two.', about: c.could.weapon, icon: 'clipboard', proves: { weapon: c.could.weapon } },
    luggage: { title: `The bags: ${c.trace.name}`, text: `${c.trace.owners}: ${two(c.could.trace)}.`, means: 'The murderer is one of these two.', about: c.could.trace, icon: 'vintage_suitcase', proves: { trace: c.could.trace } },
    fuse: { title: 'The fuse box', text: `Lightning blew the fuse at 11:00. Sharma ji changed it, and ${n(c.helper)} held the torch for him until the lights came back at 11:06.`, means: `${n(c.helper)} cannot be the murderer.`, about: [c.helper], icon: 'vintage_flashlight', proves: { clear: [c.helper] } },
    secret: { title: `Found: ${c.secret.name}`, text: `${c.secret.name[0].toUpperCase()}${c.secret.name.slice(1)}, dropped ${c.lie.spot === 'door' ? 'near the back door' : 'by the washroom'}. ${n(c.liar)}'s name is on it. What was ${n(c.liar)} doing there?`, means: `${liar} did not tell you the truth. Ask again.`, about: [c.liar], icon: c.secret.model, proves: { doubt: [c.liar] } },
    pair: { title: 'Two people who were together', text: `${n(c.pair[0])} and ${n(c.pair[1])} were together in compartment ${c.person(c.pair[0]).bay} all through the dark. Neither of them left.`, means: 'Neither of them can be the murderer.', about: c.pair, icon: 'person', proves: { clear: c.pair } },
    empty: { title: 'An empty berth', text: `${n(c.pair[0])} saw that ${n(c.liar)}'s berth was empty when the lights went out. ${n(c.liar)} said: asleep in compartment ${c.person(c.liar).bay}. That was a lie.`, means: `Ask ${liar} again: where were you really?`, about: [c.pair[0], c.liar], icon: 'person', proves: { doubt: [c.liar] } },
    ran: { title: 'Running in the dark', text: `${n(c.pair[1])} heard somebody run to the pantry, and then something heavy fell into the dustbin there.`, means: 'Look inside that dustbin.', about: [c.pair[1]], icon: 'person' },
    quarrel: { title: 'A quarrel', text: `Before the lights went out, ${n(c.helper)} heard ${v.name} say: "Tomorrow everyone will know." The answer was too quiet to hear.`, means: `${v.name} had found out something. The diary may say what.`, about: [c.helper], icon: 'person' },
    truth: { title: `Nobody was ${c.lie.spot === 'door' ? 'in' : 'at'} ${c.lie.place}`, text: `${n(c.liar)} was really ${c.lie.hid}, and saw that nobody was ${c.lie.spot === 'door' ? 'in' : 'at'} ${c.lie.place}. Somebody else is lying about it.`, means: `Who told you: "${c.lie.short}"? That person lied.`, about: [c.liar], icon: 'person', proves: { clear: [c.liar] } },
  };
  for (const k of Object.values(cards)) k.about = seated(k.about ?? []);
  return cards;
}

export const claimOf = (c, s) => {
  if (s.id === c.killer) return { short: c.lie.short, say: c.lie.claim };
  if (s.id === c.liar) return { short: `Asleep in compartment ${s.bay}`, say: `I was asleep on my berth in compartment ${s.bay}. I heard nothing.` };
  if (s.id === c.helper) return { short: 'At the fuse box with Sharma ji', say: 'I was at the front of the coach, holding the torch while Sharma ji changed the fuse.' };
  const other = c.person(c.pair.find((id) => id !== s.id));
  return { short: `In compartment ${c.person(c.pair[0]).bay} with ${other.name}`, say: `I was in compartment ${c.person(c.pair[0]).bay} with ${other.name}. We sat together until the lights came back.` };
};

// ---- what each suspect can talk about ----

// `has` is the set of clues already found. Returns what the suspect says, and the clue it gives, if any.
export function answer(c, s, topic, has) {
  const n = (id) => c.person(id).name;
  const v = c.victim; const { lie } = c;
  const isKiller = s.id === c.killer; const isLiar = s.id === c.liar;
  const caught = isLiar && (has.has('empty') || has.has('secret'));
  const [kind, target] = topic.split(':');
  switch (kind) {
    case 'where':
      if (caught) return { say: `All right, I lied. I was ${lie.hid}. ${c.secret.admit} But listen. ${lie.exposed}`, clue: 'truth', claim: true };
      if (isKiller && has.has('truth')) return { say: `I told you already. ${lie.claim} If somebody says that they did not see me, then they are wrong. It was dark!`, claim: true };
      return { say: claimOf(c, s).say, claim: true, ...(c.pair.includes(s.id) ? { clue: 'pair' } : {}) };
    case 'saw':
      if (s.id === c.pair[0]) return { say: `Just before the lights went out, I walked past compartment ${c.person(c.liar).bay}. ${n(c.liar)}'s berth was empty.`, clue: 'empty' };
      if (s.id === c.pair[1]) return { say: 'I heard somebody run to the pantry. Then something heavy fell into the dustbin there.', clue: 'ran' };
      if (s.id === c.helper) return { say: `Before the lights went out, ${v.name} was quarrelling with somebody in a low voice. ${v.He} said: "Tomorrow everyone will know." I could not hear who it was.`, clue: 'quarrel' };
      if (caught) return { say: `I will tell you the truth now. I was ${lie.hid}. ${c.secret.admit} And ${lie.exposed[0].toLowerCase() === 'i' ? lie.exposed : lie.exposed[0].toLowerCase() + lie.exposed.slice(1)}`, clue: 'truth', claim: true };
      if (isLiar) return { say: 'I saw nothing. I told you, I was asleep.' };
      return { say: 'It was completely dark. I heard the scream, like everyone else. I saw nobody.' };
    case 'victim': return { say: `${s.tie} ${s.motive} But I did not kill ${v.him}.`, motive: true };
    case 'self': return { say: `I am ${s.name}, ${s.role}. ${s.tie}` };
    // Nobody in the game may pretend to be human.
    case 'human': return { say: 'I am not a real person. I am an AI character in this game.' };
    case 'weapon':
      return c.could.weapon.includes(s.id)
        ? { say: `Yes, I went to the pantry after 10:30, but only for tea. I did not touch ${c.weapon.name}.` }
        : { say: `I know ${c.weapon.name}. It was on the pantry shelf. I did not go to the pantry tonight.` };
    case 'trace': return { say: c.could.trace.includes(s.id) ? c.trace.mine : c.trace.none };
    case 'secret':
      if (isLiar) return answer(c, s, 'where', new Set([...has, 'secret']));
      return { say: `That is not mine. It has ${n(c.liar)}'s name on it, does it not? Ask ${n(c.liar)}.` };
    case 'place':
      if (isKiller) return { say: `Nobody was there? That is not possible. ${lie.claim} Why is everybody looking at me?` };
      if (isLiar && has.has('truth')) return { say: `I am sure of it. ${lie.exposed}` };
      return { say: `I was not near ${lie.place}, so I cannot tell you who was there.` };
    case 'diary': return { say: isKiller ? `A diary? I do not know what ${v.he} wrote. It could be about anybody.` : `I did not know that ${v.he} had found out something. It is not about me.` };
    case 'about': {
      const o = c.person(target);
      if (!o || o === s) return answer(c, s, 'self', has);
      if (c.pair.includes(s.id) && c.pair.includes(o.id)) return answer(c, s, 'where', has);
      return { say: `${o.name} is ${o.role}. ${v.name} made life hard for all of us, and for ${o.name} too. Ask ${o.gender === 'female' ? 'her' : 'him'} where ${o.gender === 'female' ? 'she' : 'he'} was in the dark.` };
    }
    case 'accuse':
      if (caught && !has.has('truth')) return answer(c, s, 'where', has);
      return { say: isKiller ? `Me? No! I had my problems with ${v.name}, but I am not a murderer. Show me your proof.` : `No! I did not kill ${v.him}. You are wasting your time with me while the murderer is still on this train.` };
    default: return null;
  }
}

// What a typed or spoken question can be about, for this suspect.
export function topicsFor(c, s, has) {
  const list = {
    where: 'where the suspect was, or what they were doing, when the lights went out; their alibi; whether they lied about it',
    saw: 'what they saw or heard; whether they noticed anybody or anything strange',
    victim: `how they knew the victim ${c.victim.name}, what they thought of ${c.victim.him}, whether they had a reason, quarrel or anger`,
    self: 'who they are, their name, their work, why they are travelling',
    human: 'whether they are a real person, a human, a robot, a computer or an AI',
    accuse: 'telling them that they are the murderer, or asking if they did it',
    weapon: `${has.has('bin') ? `${c.weapon.name}, ` : ''}the murder weapon, or whether they went to the pantry`,
  };
  if (has.has('body')) list.trace = `${c.trace.name}, found on the body, or whether they own such a thing`;
  if (has.has('secret')) list.secret = `${c.secret.name} that was found ${c.lie.spot === 'door' ? 'near the back door' : 'by the washroom'}`;
  if (has.has('truth')) list.place = `the fact that nobody was ${c.lie.spot === 'door' ? 'in' : 'at'} ${c.lie.place}`;
  if (has.has('diary')) list.diary = 'the diary of the victim, or what was written in it';
  for (const o of c.suspects) if (o !== s) list[`about:${o.id}`] = `their opinion of ${o.name} (${o.role}), or whom they suspect, when ${o.name} is named`;
  list.chat = 'a greeting, thanks, small talk, or anything that fits none of the others';
  return list;
}

// Questions to tap, most useful first.
export function questionsFor(c, s, has, asked) {
  const q = [
    ['where', 'Where were you when the lights went out?'],
    ['saw', 'Did you see or hear anything?'],
    ['victim', `How did you know ${c.victim.name}?`],
  ];
  if (has.has('truth')) q.push(['place', `Who was ${c.lie.spot === 'door' ? 'in' : 'at'} ${c.lie.place}?`]);
  if (has.has('secret')) q.push(['secret', `Do you know this thing: ${c.secret.name}?`]);
  if (has.has('bin')) q.push(['weapon', 'Did you go to the pantry tonight?']);
  if (has.has('body')) q.push(['trace', `We found ${c.trace.name} on the body. What do you know about that?`]);
  if (has.has('diary')) q.push(['diary', 'What did the diary mean?']);
  const again = s.id === c.liar && !has.has('truth') && (has.has('empty') || has.has('secret'));
  const list = q.map(([topic, text]) => ({ topic, text, asked: asked.has(`${s.id}|${topic}`) }));
  if (again) list.unshift({ topic: 'where', text: 'You were not in your berth. Where were you really?', asked: false });
  return list.filter((x, i) => !(again && i === 1)).sort((a, b) => a.asked - b.asked);
}

// ---- directions: what to do next ----

export function leads(c, has, claims) {
  const n = (id) => c.person(id).name;
  const spot = c.lie.spot === 'door' ? 'the back door' : 'the washroom';
  const witness = c.suspects.find((s) => { const { clue } = answer(c, s, 'saw', has); return clue && !has.has(clue); });
  const solved = has.has('truth') && (has.has('register') || has.has('luggage'));
  const all = [
    { id: 'body', where: 'body', text: `Look at the body in compartment 2.`, why: 'The murderer may have left something behind.', done: has.has('body') },
    { id: 'claims', count: `${claims}/5`, text: 'Ask all five where they were in the dark.', why: 'Two of them will lie to you.', done: claims >= 5 },
    { id: 'saw', where: witness?.id, text: 'Ask people what they saw or heard.', why: 'Somebody noticed an empty berth. Somebody else heard running.', done: !witness },
    { id: 'fuse', where: 'fuse', text: 'Check the fuse box at the front of the coach.', why: 'It shows who was busy there in the dark.', done: has.has('fuse') },
    { id: 'bin', where: 'bin', text: 'Look inside the dustbin in the pantry.', why: 'Something is missing from the pantry shelf.', done: has.has('bin') },
    { id: 'register', where: 'register', text: 'Read the pantry register.', why: 'The weapon came from the pantry. Who went there?', done: has.has('register'), after: has.has('bin') },
    { id: 'luggage', where: 'luggage', text: `Search the bags in compartment 1 for ${c.trace.name}.`, why: 'It was on the body. Whose is it?', done: has.has('luggage'), after: has.has('body') },
    { id: 'secret', where: 'secret', text: `Look around ${spot}.`, why: 'Somebody was hiding there.', done: has.has('secret'), after: has.has('empty') || claims >= 3 },
    { id: 'liar', where: c.liar, text: `Ask ${n(c.liar)} again: where were you really?`, why: `${n(c.liar)} was not in the berth.`, done: has.has('truth'), after: has.has('empty') || has.has('secret') },
    { id: 'diary', where: 'diary', text: `Read the diary of ${c.victim.name}.`, why: 'It may tell you why.', done: has.has('diary'), after: has.has('quarrel') || has.has('body') },
    { id: 'accuse', where: 'accuse', text: `Open your notebook. Who said they were ${c.lie.spot === 'door' ? 'in' : 'at'} ${c.lie.place}?`, why: 'The murderer lied about that place, took the weapon and left the trace. Only one person fits all three.', done: false, after: solved },
  ];
  const open = all.filter((l) => !l.done && l.after !== false);
  if (solved) open.sort((a, b) => (b.id === 'accuse') - (a.id === 'accuse'));
  return open.slice(0, 3).map(({ id, where, text, why, count }) => ({ id, where: where ?? null, text, why, count }));
}

// ---- the ending ----

export function solution(c) {
  const k = c.person(c.killer); const n = (id) => c.person(id).name; const v = c.victim;
  return {
    who: `${k.name}, ${k.role}, murdered ${v.name}.`,
    why: `${k.name} ${c.truth}. ${v.name} had found out.`,
    proofs: [
      `The lie. ${k.name} said: "${c.lie.claim}" But ${n(c.liar)} was ${c.lie.hid} and saw nobody there.`,
      `The weapon. Only ${n(c.could.weapon[0])} and ${n(c.could.weapon[1])} went to the pantry, and ${n(c.could.weapon[1])} was with somebody else in the dark.`,
      `The trace. ${c.trace.name[0].toUpperCase()}${c.trace.name.slice(1)} was on the body. Only ${n(c.could.trace[0])} and ${n(c.could.trace[1])} could leave it, and ${n(c.could.trace[1])} was with somebody else in the dark.`,
    ],
  };
}

// How each passenger says hello before anything has happened.
export const hello = (s) => `Hello! I am ${s.name}, and I come from ${s.home}. I am ${s.role}. ${s.tie}`;

export const LINES = {
  aboard: (v) => `Welcome aboard, detective. I am Sharma ji, your ticket examiner. The passenger in compartment 2 is ${v.name}, ${v.who}. People say that ${v.he} is ${v.nature}. Five more people are in this coach tonight, and all of them know ${v.him}. Come and meet them.`,
  welcome: (v, station) => `Ladies and gentlemen, this is Sharma ji, your ticket examiner. In the dark, somebody murdered ${v.name}. The doors stay locked until ${station}. The police will board there. Detective, find the murderer before we arrive.`,
  half: 'Half the journey is over, detective. The murderer is hoping that you are slow.',
  last: (station) => `One minute to ${station}, detective. Get ready to name the murderer.`,
  accuse: (station) => `We are arriving at ${station}. The police are on the platform. Tell me now. Who is the murderer?`,
  caught: (c) => `Well done, detective! ${solution(c).who} ${solution(c).why} The police will take it from here.`,
  escaped: (c) => `Oh no, detective. You sent away the wrong person. ${solution(c).who} ${solution(c).why}`,
};
export const STATIONS = ['Ratlam Junction', 'Itarsi Junction', 'Nagpur Junction', 'Vijayawada Junction', 'Kota Junction', 'Bhusawal Junction', 'Jhansi Junction', 'Guntakal Junction'];
