// Builds a new murder for every ride.
// The solution (who was where, who could take the weapon, who left the trace) is worked out here in code,
// so a case can always be solved. The kinds of murder are in stories.js. Sarvam then writes the people and their reasons.
import { randomInt } from 'node:crypto';
import { ALIBIS, FIBS, LIES, PAPERS, QUARRELS, SPOTS, STORIES, TIES, TOGETHER } from './stories.js';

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

// Everything on the pantry shelf.
const SHELF = ['brass_vase_01', 'cross_pein_hammer', 'carved_wooden_elephant', 'brass_pot_01', 'modified_thermos'];

// Why an innocent person lied about where they were.
const SECRETS = [
  { model: 'cigarette_pack', name: 'a cigarette packet', admit: 'I was smoking. It is not allowed on the train, so I lied.' },
  { model: 'cassette_player', name: 'a small tape recorder', admit: 'I was secretly recording a love song for somebody. I was too shy to say it.' },
  { model: 'vintage_pocket_watch', name: 'an old pocket watch', admit: 'I had found that watch on the platform and kept it. I was hiding it, so I lied.' },
  { model: 'fishermans_hat', name: 'a hat', admit: 'I was hiding from the ticket examiner. I do not have a ticket, so I lied.' },
  { model: 'bananas', name: 'a bunch of bananas', admit: 'I was secretly eating bananas. I had told everyone that I was fasting, so I lied.' },
  { model: 'made_letter', name: 'a love letter', admit: 'I was reading a love letter. I did not want anybody to laugh at me, so I lied.' },
  { model: 'small_plastic_torch', name: 'a small torch', admit: 'I was counting my money with a torch. I did not want anybody to know how much I carry, so I lied.' },
  { model: 'vintage_lighter', name: 'an old lighter', admit: 'I was looking for my lighter. My family thinks that I have stopped smoking, so I lied.' },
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
  {
    title: 'The Last Over', who: 'the owner of a cricket team', nature: 'generous to journalists and merciless to players',
    people: [
      { role: 'a cricket coach', tie: 'I trained the team for six years.', motive: 'I was blamed for every defeat and lost my job.' },
      { role: 'a former captain', tie: 'I led the team for three seasons.', motive: 'I was dropped from the team on the day of the final.' },
      { role: 'the team manager', tie: 'I planned every journey of the team.', motive: 'I paid for the hotels myself and never got the money back.' },
      { role: 'a bat maker', tie: 'I made the bats for the team.', motive: 'My workshop closed because my bills were never paid.' },
      { role: 'a sports reporter', tie: 'I wrote about every match.', motive: 'I was called a liar in public and lost my newspaper column.' },
    ],
    truth: 'was selling secrets of the team to gamblers and was going to be reported', diary: 'Somebody sells our plans before every match. I have the proof, and tomorrow the league will have it too.',
  },
  {
    title: 'The Empty Frame', who: 'a collector of old paintings', nature: 'full of praise for art and full of contempt for artists',
    people: [
      { role: 'a painter', tie: 'I sold my first paintings there.', motive: 'My best painting was bought for almost nothing and sold for lakhs.' },
      { role: 'a museum guide', tie: 'I showed the collection to visitors.', motive: 'I was blamed for a broken statue and had to pay for it.' },
      { role: 'a frame maker', tie: 'I made all the frames.', motive: 'I worked for two years and was paid for two months.' },
      { role: 'an art teacher', tie: 'My students visited the collection every year.', motive: 'The prize money for my students was never given.' },
      { role: 'a night watchman', tie: 'I guarded the house for ten years.', motive: 'I was thrown out without my pension.' },
    ],
    truth: 'had swapped a famous painting for a copy and was about to be found out', diary: 'The painting on my wall is a copy. I know who has the real one, and tomorrow I will say it aloud.',
  },
];
const JOBS = {
  doctor: { role: 'a doctor', tie: 'I was the family doctor.', motive: 'I was going to be blamed in public for a wrong treatment.' },
  constable: { role: 'a railway constable', tie: 'We met many times because of old police complaints.', motive: 'A false complaint was going to cost me my job.' },
};
const MANNERS = ['nervous, speaks in short bursts', 'proud and easily offended', 'calm and very polite', 'chatty and dramatic', 'tired and grumpy', 'warm, with dry humour'];

const pronouns = (gender) => (gender === 'female' ? { he: 'she', his: 'her', him: 'her', His: 'Her', He: 'She' } : { he: 'he', his: 'his', him: 'him', His: 'His', He: 'He' });
const fill = (text, words) => text.replace(/\{(\w+)\}/g, (_, k) => words[k]);

// `seen` are the storylines this detective has just played, so that the next journey is a different one.
export function plot(seen = []) {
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

  // killer; liar (innocent, but lied); pair (were together); helper (has a proof of their own)
  const [killer, liar, ...safe] = shuffle(cast);
  // The two friends sat where the liar's empty place was not right in front of them.
  safe.sort((a, b) => (a.bay === liar.bay) - (b.bay === liar.bay));
  const [one, two, helper] = safe;
  const [weaponToo, traceToo] = shuffle(safe);
  const all = Object.keys(STORIES); const fresh = all.filter((id) => !seen.slice(1 - all.length).includes(id));
  const story = pick(fresh); const kind = STORIES[story];
  const v = pick(VICTIMS);
  const victim = { ...v, name: pick(v.names), ...pronouns(v.gender) };
  const c = {
    story, victim, suspects: cast, shelf: SHELF, weapon: pick(kind.weapons), trace: pick(kind.traces), secret: pick(SECRETS), lie: LIES[pick(kind.lies)],
    proof: pick(kind.alibis.filter((x) => x !== 'tape' || liar.bay !== 3)), paper: pick(Object.keys(PAPERS)), fib: randomInt(FIBS.length), together: randomInt(TOGETHER.length), quarrel: randomInt(QUARRELS.length),
    killer: killer.id, liar: liar.id, pair: [one.id, two.id], helper: helper.id,
    could: { weapon: [killer.id, weaponToo.id], trace: [killer.id, traceToo.id], place: [killer.id, liar.id] },
  };
  // Everybody has an old story with the next one in the row. The cast was mixed before the roles were given, so this says nothing about them.
  c.ties = shuffle(TIES.map((_, i) => i)).slice(0, 5).map((tie, i) => ({ tie, from: cast[i].id, to: cast[(i + 1) % 5].id }));
  // The murderer sounds helpful, and sends the detective after somebody who never left their seat.
  c.blamed = [weaponToo, traceToo].find((s) => c.pair.includes(s.id)).id;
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
- "nature" shows why people disliked the victim. It completes the sentence "People say that ${c.victim.he} is ...", so it starts with an adjective, like "rich, greedy and rude to everyone". It has no verb such as gave, took or treats.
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
  // It is spoken as "People say that he is …", so "gave no praise" or "cheats everyone" would be wrong.
  if (/^(he|she|they|people|is|was|were|has|had|never|always|would|could|did|gave|took|made|paid|kept|stole|broke|left|said|told|got|\w*[^su\s]s)\b/i.test(s.nature.trim())) return false;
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

const capital = (text) => text.replace(/(^|[.!?]"? )([a-z])/g, (_, before, letter) => before + letter.toUpperCase());

// The old story that this person tells, or the one that is told about them.
const storyOf = (c, side, id) => {
  const t = c.ties?.find((x) => x[side] === id); if (!t) return null;
  const [a, b] = [t.from, t.to].map((x) => { const s = c.person(x); return { ...s, ...pronouns(s.gender) }; }); const tie = TIES[t.tie];
  return { id: `tie-${a.id}`, title: tie.title, a, b, told: tie.a(a, b, c.victim), reply: tie.b(a, b, c.victim) };
};
// What the detective knows about the old stories of one person, for the notebook.
export const storiesOf = (c, s, has) => ['from', 'to'].map((side) => [side, storyOf(c, side, s.id)]).filter(([, x]) => x && has.has(x.id)).map(([side, x]) => ({ with: side === 'from' ? x.b.name : x.a.name, title: x.title }));

// Each clue: what the card says, and what it proves on the board.
export function clueCards(c) {
  const n = (id) => c.person(id).name;
  const two = (ids) => { const [a, b] = c.suspects.filter((s) => ids.includes(s.id)); return `${a.name} and ${b.name}`; };
  const v = c.victim; const w = c.weapon; const liar = n(c.liar); const bay = c.person(c.liar).bay;
  const kind = STORIES[c.story]; const alibi = ALIBIS[c.proof]; const paper = PAPERS[c.paper]; const fib = FIBS[c.fib]; const bare = (name) => name.replace(/^(the|a|an) /, '');
  // `means` helps the player to think. `about` is the people to ask next, always in the order they sit, so that it gives nothing away.
  const seated = (ids) => c.suspects.map((s) => s.id).filter((id) => ids.includes(id));
  const cards = {
    body: { title: 'The body', text: fill(kind.body(v, w, c.trace), v), means: kind.bodyMeans, icon: 'body' },
    diary: { title: paper.title, text: `${paper.intro(v)} "${c.diary}"`, means: 'So the murderer had a secret to hide.', icon: paper.model },
    bin: { title: kind.bin.title(bare(w.name)), text: kind.bin.text(w), means: kind.bin.means, icon: w.model },
    register: { title: kind.register.title, text: kind.register.text(two(c.could.weapon), w), means: 'Remember both names. What do they say about it?', about: c.could.weapon, icon: kind.register.icon, proves: { weapon: c.could.weapon } },
    luggage: { title: kind.luggage.title(bare(c.trace.name)), text: `${kind.luggage.text} Only two people ${c.trace.fits}: ${two(c.could.trace)}.`, means: 'Remember both names. What do they say about it?', about: c.could.trace, icon: kind.luggage.icon, proves: { trace: c.could.trace } },
    fuse: { title: alibi.title, text: alibi.text(n(c.helper)), means: `What does this tell you about ${n(c.helper)}?`, about: [c.helper], icon: alibi.icon, proves: { clear: [c.helper] } },
    secret: { title: `Found: ${c.secret.name}`, text: `${c.secret.name} was dropped ${SPOTS[c.lie.spot].near}. ${liar}'s name is on it. What was ${liar} doing there?`, means: `Does that fit what ${liar} told you?`, about: [c.liar], icon: c.secret.model, proves: { doubt: [c.liar] } },
    pair: { title: 'Two people who were together', text: `${n(c.pair[0])} and ${n(c.pair[1])} were together in compartment ${c.person(c.pair[0]).bay} all through the dark. Neither of them left.`, means: 'Is there any reason to doubt them?', about: c.pair, icon: 'person', proves: { clear: c.pair } },
    empty: { title: fib.title, text: fib.card(bay, n(c.pair[0]), liar), means: `So where was ${liar} really?`, about: [c.pair[0], c.liar], icon: 'person', proves: { doubt: [c.liar] } },
    ran: { title: kind.ran.title, text: kind.ran.card(n(c.pair[1])), means: kind.ran.means, about: [c.pair[1]], icon: 'person' },
    quarrel: { title: 'A quarrel', text: fill(QUARRELS[c.quarrel].card(n(c.helper), v), v), means: `${v.name} had found out something. ${paper.name} may say what.`, about: [c.helper], icon: 'person' },
    truth: { title: `Nobody was ${c.lie.at}`, text: `${liar} was really ${c.lie.hid}, and saw nobody else there.`, means: `Did anybody else tell you that they were ${c.lie.at}?`, about: [c.liar], icon: 'person', proves: { clear: [c.liar] } },
  };
  if (c.blamed) cards.steps = { title: 'Steps in the dark', text: `${n(c.killer)} heard somebody walk past in the dark, and thinks that it was ${n(c.blamed)}.`, means: `Can anybody else say where ${n(c.blamed)} was?`, about: [c.killer, c.blamed], icon: 'person' };
  for (const s of c.suspects) { const x = storyOf(c, 'from', s.id); if (x) cards[x.id] = { title: x.title, text: `${x.a.name} told you: ${x.told}`, means: `This is an old story, not a proof. What does ${x.b.name} say about it?`, about: [x.a.id, x.b.id], icon: 'person' }; }
  for (const k of Object.values(cards)) { k.title = capital(k.title); k.text = capital(k.text); k.means = capital(k.means); }
  for (const k of Object.values(cards)) k.about = seated(k.about ?? []);
  return cards;
}

export const claimOf = (c, s) => {
  if (s.id === c.killer) return { short: c.lie.short, say: c.lie.claim };
  if (s.id === c.liar) return { short: FIBS[c.fib].short(s.bay), say: FIBS[c.fib].say(s.bay) };
  if (s.id === c.helper) return { short: ALIBIS[c.proof].short, say: ALIBIS[c.proof].say };
  const other = c.person(c.pair.find((id) => id !== s.id));
  return { short: `In compartment ${c.person(c.pair[0]).bay} with ${other.name}`, say: `I was in compartment ${c.person(c.pair[0]).bay} with ${other.name}. ${TOGETHER[c.together]}` };
};

// ---- what each suspect can talk about ----

// `has` is the set of clues already found. Returns what the suspect says, and the clue it gives, if any.
export function answer(c, s, topic, has) {
  const n = (id) => c.person(id).name;
  const v = c.victim; const { lie } = c; const kind = STORIES[c.story];
  const isKiller = s.id === c.killer; const isLiar = s.id === c.liar;
  const caught = isLiar && (has.has('empty') || has.has('secret'));
  const [about, target] = topic.split(':');
  switch (about) {
    case 'where':
      if (caught) return { say: `All right, I lied. I was ${lie.hid}. ${c.secret.admit} But listen. ${lie.exposed}`, clue: 'truth', claim: true };
      if (isKiller && has.has('truth')) return { say: `I told you already. ${lie.claim} If somebody says that they did not see me, then they are wrong. It was dark!`, claim: true };
      return { say: claimOf(c, s).say, claim: true, ...(c.pair.includes(s.id) ? { clue: 'pair' } : {}) };
    case 'saw':
      if (s.id === c.pair[0]) return { say: FIBS[c.fib].seen(c.person(c.liar).bay, n(c.liar)), clue: 'empty' };
      if (s.id === c.pair[1]) return { say: kind.ran.say, clue: 'ran' };
      if (s.id === c.helper) return { say: `Before the lights went out, ${v.name} was quarrelling with somebody in a low voice. ${v.He} said: "${QUARRELS[c.quarrel].said}" I could not hear who it was.`, clue: 'quarrel' };
      if (caught) return { say: `I will tell you the truth now. I was ${lie.hid}. ${c.secret.admit} And listen. ${lie.exposed}`, clue: 'truth', claim: true };
      if (isLiar) return { say: FIBS[c.fib].again };
      if (!c.blamed) return { say: 'It was completely dark. I heard the scream, like everyone else. I saw nobody.' };
      return { say: `Somebody walked past me in the dark. I did not see a face, but I think it was ${n(c.blamed)}.`, clue: 'steps' };
    case 'victim': return { say: `${s.tie} ${s.motive} But I did not kill ${v.him}.`, motive: true };
    case 'know': {
      const x = storyOf(c, 'from', s.id);
      return x ? { say: `Yes, I have known ${x.b.name} for a long time. ${x.told}`, clue: x.id } : { say: 'I met the others tonight, on this train. I do not know them well.' };
    }
    case 'self': return { say: `I am ${s.name}, ${s.role}. ${s.tie}` };
    // Nobody in the game may pretend to be human.
    case 'human': return { say: 'I am not a real person. I am an AI character in this game.' };
    case 'weapon':
      return c.could.weapon.includes(s.id)
        ? { say: kind.register.yes(c.weapon.name) }
        : { say: kind.register.no() };
    case 'trace': return { say: c.could.trace.includes(s.id) ? c.trace.mine : c.trace.none };
    case 'secret':
      if (isLiar) return answer(c, s, 'where', new Set([...has, 'secret']));
      return { say: `That is not mine. It has ${n(c.liar)}'s name on it, does it not? Ask ${n(c.liar)}.` };
    case 'place':
      if (isKiller) return { say: `Nobody was there? That is not possible. ${lie.claim} Why is everybody looking at me?` };
      if (isLiar && has.has('truth')) return { say: `I am sure of it. ${lie.exposed}` };
      return { say: `I was somewhere else, so I cannot tell you who was ${lie.at}.` };
    case 'diary': return { say: isKiller ? `I do not know what ${v.he} wrote. It could be about anybody.` : `I did not know that ${v.he} had found out something. It is not about me.` };
    case 'about': {
      const o = c.person(target);
      if (!o || o === s) return answer(c, s, 'self', has);
      const mine = storyOf(c, 'from', s.id); const theirs = storyOf(c, 'to', s.id);
      if (mine?.b.id === o.id) return answer(c, s, 'know', has);
      if (theirs?.a.id === o.id) return { say: has.has(theirs.id) ? theirs.reply : `${o.name} and I have known each other for a long time. Ask ${theirs.a.him} how. I would like to hear that story too.` };
      if (c.pair.includes(s.id) && c.pair.includes(o.id)) return answer(c, s, 'where', has);
      return { say: `${o.name} is ${o.role}. ${v.name} made life hard for all of us, and for ${o.name} too. Ask ${o.gender === 'female' ? 'her' : 'him'} where ${o.gender === 'female' ? 'she' : 'he'} was in the dark.` };
    }
    // Everybody feels the same and suspects somebody, so neither answer says anything about who did it.
    case 'feel': return { say: [`Yes, I am afraid. ${v.name} was killed only a few steps from my seat.`, 'I am shocked. I will not close my eyes tonight. Would you?', 'My hands are shaking. A murderer is on this train with us, and all the doors are locked.'][c.suspects.indexOf(s) % 3] };
    case 'suspect': {
      const o = c.suspects[(c.suspects.indexOf(s) + 1) % 5]; const { him } = pronouns(o.gender);
      return { say: `I do not know who did it, and I will not blame anybody without proof. But ${o.name} was angry with ${v.name} too. Ask me how I know ${him}.` };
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
    know: 'whether they know any of the other passengers, or have an old friend, enemy, debt or story among them, when no passenger is named',
    self: 'who they are, their name, their work, why they are travelling',
    human: 'whether they are a real person, a human, a robot, a computer or an AI',
    accuse: `the detective says that ${s.name} is the murderer, or asks whether ${s.name} did it ("Did you kill him?", "It was you!")`,
    suspect: 'whom they suspect, who the murderer might be, or why somebody would do this, when no passenger is named ("Who do you think killed him?")',
    feel: 'how they feel now: whether they are afraid, nervous, sad, angry, tired or hiding a feeling ("Are you scared? You look nervous.")',
    weapon: `${has.has('bin') ? `${c.weapon.name}, ` : ''}the murder weapon, or ${STORIES[c.story].register.topic}`,
  };
  if (has.has('body')) list.trace = `${c.trace.name}, ${STORIES[c.story].traceTopic}, or whether that is theirs`;
  if (has.has('secret')) list.secret = `${c.secret.name} that was found ${SPOTS[c.lie.spot].near}`;
  if (has.has('truth')) list.place = `the fact that nobody was ${c.lie.at}`;
  if (has.has('diary')) list.diary = `${PAPERS[c.paper].name} of the victim, or what was written in it`;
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
  if (c.ties) q.push(['know', 'Do you know anybody else on this train?']);
  const told = storyOf(c, 'to', s.id);
  if (told && has.has(told.id)) q.push([`about:${told.a.id}`, `${told.a.name} told me an old story about you. Is it true?`]);
  if (has.has('truth')) q.push(['place', `Who was ${c.lie.at}?`]);
  if (has.has('secret')) q.push(['secret', `Do you know this thing: ${c.secret.name}?`]);
  if (has.has('bin')) q.push(['weapon', STORIES[c.story].register.ask]);
  if (has.has('body')) q.push(['trace', STORIES[c.story].askTrace(c.trace)]);
  if (has.has('diary')) q.push(['diary', `What did ${PAPERS[c.paper].name} mean?`]);
  const again = s.id === c.liar && !has.has('truth') && (has.has('empty') || has.has('secret'));
  const list = q.map(([topic, text]) => ({ topic, text, asked: asked.has(`${s.id}|${topic}`) }));
  if (again) list.unshift({ topic: 'where', text: 'You did not tell me the truth. Where were you really?', asked: false });
  return list.filter((x, i) => !(again && i === 1)).sort((a, b) => a.asked - b.asked);
}

// ---- listening: what did they say? ----

// Things nobody ever says on this train, so a wrong choice can never be mistaken for a clue. The right one is always shown afterwards.
const NEVER = {
  where: ['Listening to the cricket score in the next coach', 'Writing a postcard by the window', 'Looking for a lost shoe under the seat', 'Asking a stranger for a phone charger'],
  truth: ['I told you the truth. I never left my seat.', 'Somebody else is lying, not me.', 'I have nothing more to say to you.'],
  saw: ['A window was broken.', 'A child was crying.', 'The train had stopped.', 'A dog was barking.'],
  victim: ['We had a big fight about a cricket match.', 'I lent out my best umbrella and never got it back.', 'I was never invited to the wedding, and it still hurts.', 'My old radio was broken, and nobody said sorry.'],
};
const YES = 'Yes, but I did nothing wrong.'; const NO = 'No, that was not me.'; const FORGOT = 'I do not remember.';
// Three short meanings of an answer, one of them right, or null if this answer is not a good one to guess.
export function quiz(c, s, topic, has) {
  const said = answer(c, s, topic, has); let right;
  if (topic === 'where') right = said.clue === 'truth' ? `I lied. I was ${c.lie.hid}.` : claimOf(c, s).short;
  else if (topic === 'saw') right = { empty: `${c.person(c.liar).name} was not there.`, ran: 'Somebody ran past in the dark.', steps: c.blamed && `It was ${c.person(c.blamed).name} who walked past.`, quarrel: `${c.victim.name} was quarrelling with somebody.`, truth: `I lied. I was ${c.lie.hid}.` }[said.clue] ?? 'I saw nobody.';
  else if (topic === 'victim') right = s.motive;
  else if (topic === 'weapon' || topic === 'trace') right = c.could[topic].includes(s.id) ? YES : NO;
  else return null;
  const pool = NEVER[said.clue === 'truth' ? 'truth' : topic];
  const wrong = pool ? shuffle(pool).slice(0, 2) : [YES, NO, FORGOT].filter((x) => x !== right);
  const options = shuffle([right, ...wrong]);
  return { options, right: options.indexOf(right) };
}

// ---- directions: what to do next ----

// Each step is an open question. The hint behind it says where to go, and Sharma ji gives it for a few points.
// The first two steps are free, so that everybody learns how the game works.
export function leads(c, has, claims) {
  const n = (id) => c.person(id).name;
  const kind = STORIES[c.story]; const alibi = ALIBIS[c.proof];
  const witness = c.suspects.find((s) => { const { clue } = answer(c, s, 'saw', has); return clue && !has.has(clue); });
  const solved = has.has('truth') && (has.has('register') || has.has('luggage'));
  const all = [
    { id: 'body', free: true, where: 'body', text: `Look at the body ${kind.at}.`, why: 'The murderer may have left something behind.', done: has.has('body') },
    { id: 'claims', free: true, count: `${claims}/5`, text: 'Ask all five where they were in the dark.', why: 'Not everybody will tell you the truth.', done: claims >= 5 },
    { id: 'saw', ask: 'Did anybody notice something in the dark?', where: witness?.id, text: 'Ask people what they saw or heard.', why: `${witness?.name} has something to tell you.`, done: !witness },
    { id: 'fuse', ask: 'Can anybody prove where they were?', where: 'fuse', text: alibi.look, why: alibi.why, done: has.has('fuse') },
    { id: 'bin', ask: 'What was the murder weapon, and where is it now?', where: 'bin', text: kind.bin.look, why: kind.bin.why, done: has.has('bin') },
    { id: 'register', ask: `Who could have taken ${c.weapon.name}?`, where: 'register', text: kind.register.look, why: kind.register.why, done: has.has('register'), after: has.has('bin') },
    { id: 'luggage', ask: `Who does this clue point to: ${c.trace.name}?`, where: 'luggage', text: kind.luggage.look(c.trace.name), why: kind.luggage.why, done: has.has('luggage'), after: has.has('body') },
    { id: 'secret', ask: 'Was somebody hiding on this train?', where: 'secret', text: SPOTS[c.lie.spot].look, why: 'Somebody was hiding there.', done: has.has('secret'), after: has.has('empty') || claims >= 3 },
    { id: 'liar', ask: 'Whose story cannot be true?', where: c.liar, text: `Ask ${n(c.liar)} again: where were you really?`, why: `What ${n(c.liar)} told you cannot be true.`, done: has.has('truth'), after: has.has('empty') || has.has('secret') },
    { id: 'diary', ask: `Why did ${c.victim.name} have to die?`, where: 'diary', text: `Read ${PAPERS[c.paper].name} in compartment 2.`, why: 'It may tell you why.', done: has.has('diary'), after: has.has('quarrel') || has.has('body') },
    { id: 'accuse', ask: 'You have seen enough to name the murderer. Who was it?', where: 'accuse', text: 'Read again what each of the five told you. Can all of it be true?', why: 'The murderer had the chance, left something behind, and was not where they said.', done: false, after: solved },
  ];
  const open = all.filter((l) => !l.done && l.after !== false);
  if (solved) open.sort((a, b) => (b.id === 'accuse') - (a.id === 'accuse'));
  return open.slice(0, 3).map(({ id, free = false, ask, where, text, why, count }) => ({ id, free, ask, where: where ?? null, text, why, count }));
}
// What the detective sees of a step before the hint.
export const covered = (l, hinted) => (l.free || hinted.has(l.id) ? { id: l.id, open: true, where: l.where, text: l.text, why: l.why, count: l.count } : { id: l.id, open: false, where: l.id === 'accuse' ? 'accuse' : null, text: l.ask, why: '' });
export const secretOpen = (has, claims) => has.has('empty') || has.has('secret') || claims >= 3;

// ---- the ending ----

export function solution(c, has = new Set()) {
  const k = c.person(c.killer); const n = (id) => c.person(id).name; const v = c.victim; const kind = STORIES[c.story];
  return {
    who: `${k.name}, ${k.role}, murdered ${v.name}.`,
    why: `${k.name} ${c.truth}. ${v.name} had found out.`,
    proofs: [
      `The lie. ${k.name} said: "${c.lie.claim}" But ${n(c.liar)} was ${c.lie.hid} and saw nobody else there.${has.has('steps') ? ` The steps in the dark were a trick, to make you think of ${n(c.blamed)}.` : ''}`,
      `The weapon. Only ${n(c.could.weapon[0])} and ${n(c.could.weapon[1])} ${kind.register.did}, and ${n(c.could.weapon[1])} was with somebody else in the dark.`,
      `The mark. ${capital(kind.proof(c.trace))} Only ${n(c.could.trace[0])} and ${n(c.could.trace[1])} ${c.trace.fits}, and ${n(c.could.trace[1])} was with somebody else in the dark.`,
    ],
  };
}

// How each passenger says hello before anything has happened.
export const hello = (s) => `Hello! I am ${s.name}, and I come from ${s.home}. I am ${s.role}. ${s.tie}`;

export const LINES = {
  aboard: (v) => `Welcome aboard, detective. I am Sharma ji, your ticket examiner. The passenger in compartment 2 is ${v.name}, ${v.who}. People say that ${v.he} is ${v.nature}. Five more people are in this coach tonight, and all of them know ${v.him}. Come and meet them.`,
  welcome: ({ victim: v, story }, station) => `Ladies and gentlemen, this is Sharma ji, your ticket examiner. In the dark, somebody murdered ${v.name}. The body is ${STORIES[story].at}. The doors stay locked until ${station}. The police will board there. Detective, find the murderer before we arrive.`,
  half: 'Half the journey is over, detective. The murderer is hoping that you are slow.',
  last: (station) => `One minute to ${station}, detective. Get ready to name the murderer.`,
  accuse: (station) => `We are arriving at ${station}. The police are on the platform. Tell me now. Who is the murderer?`,
  caught: (c) => `Well done, detective! ${solution(c).who} ${solution(c).why} The police will take it from here.`,
  escaped: (c) => `Oh no, detective. You sent away the wrong person. ${solution(c).who} ${solution(c).why}`,
};
export const STATIONS = ['Ratlam Junction', 'Itarsi Junction', 'Nagpur Junction', 'Vijayawada Junction', 'Kota Junction', 'Bhusawal Junction', 'Jhansi Junction', 'Guntakal Junction'];
