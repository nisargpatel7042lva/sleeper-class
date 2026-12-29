# Sleeper Class

**A murder mystery on an Indian night train. Every passenger speaks a different language. You question them in yours. Tap Live translation, and your phone translates out loud with Sarvam AI.**

### [Play it now: sleeper-class.vercel.app](https://sleeper-class.vercel.app) · [Watch the 2-minute demo](https://x.com/NisargPatel5563/status/2137411987093303518)

Walk through the coach, search it, and question five passengers from five different states. Speak Hindi, Gujarati, Tamil or eight other languages. Find the murderer before the train reaches the next station.

**Are you the one who always wants to work out who did it, like Sherlock Holmes? Then this case is yours.**

![Questioning a passenger: they answer in their own language, and the detective's phone shows and speaks the translation](docs/questioning.jpg)

## The game

1. **Meet everybody.** The ticket examiner introduces the passengers one by one. Each says hello in the language of their own state. Tap **Live translation** to understand them.
2. **The lights go out.** For six minutes the train is dark. When the lights come back, a passenger is dead.
3. **Investigate.** You have ten minutes until the next station. A label floats over everything you can use: tap it, and you walk there. Question the five suspects by voice, by typing, or by tapping a question.
4. **Open the clues.** Every find becomes a clue card. Open it any time, turn the object round, read what it tells you, and ask the people it points to. Note in your notebook who fits. The game never fills that in for you.
5. **Listen first, translate later.** Before you translate an answer, you can guess what the passenger said: one right meaning, two wrong ones, 10 points. The wrong ones are never about the case.
6. **Stuck?** The card at the top asks the next open question. Sharma ji, the ticket examiner, can give you a spoken hint for 10 points, and then takes you there.
7. **Accuse somebody.** You get one try. Then the case file shows who did it and how the clues prove it.
8. **Say hello to your neighbours.** Hear again what each passenger told you, with its meaning. Then try six useful phrases in their language, such as "How are you?" and "How much is this?". Bulbul says them, you repeat them, and Saaras writes down what it heard to check that it recognised your words.

On a phone you choose how to hold it: sideways, with the person on one side and your translator on the other, or upright, with one hand. Every button is in the player's language.

**One voice at a time.** Passengers speak the language of their state. Switch on Live translation, and you hear them in your language instead, while their own words stay on the screen. It also translates what was just said. You can speak any of the 11 languages at any time: Saaras recognises it, whatever language you picked for the screen.

![Tapan from West Bengal introduces himself in Bengali, with Live translation on](docs/introduction.jpg)

![The sleeper coach on a phone held sideways, with labels over the passengers](docs/coach.jpg)

![A clue card: what the body tells you, and a question to think about](docs/clue.jpg)

## Why it is useful

Move to another state for college or work, and you can spend months around people you cannot follow. It is easy to tune their languages out, because nothing makes you listen. Sleeper Class is for students and workers who move, for travellers, and for anyone who wants to get used to the languages around them.

This is a murder mystery you solve by listening to people who speak other Indian languages, and you leave knowing a few phrases of each. It is not a language course. It helps you pick up phrases and get used to hearing other languages, and it shows that a phone with Sarvam AI is enough to talk to people from other states. Your phrases are kept on your device, and every ride brings other languages out of ten.

![Learning to greet the passengers: tap to listen, tap the microphone to say it yourself](docs/phrases.jpg)

### Five storylines, and a new case every ride that can always be solved

| The body is found | How it happened | What the murderer left behind | Who could do it |
|---|---|---|---|
| On a berth in compartment 2 | A blow in the dark | A mark on the body | The pantry register |
| On the pantry floor | Poison in the tea | A tea order | Who opened the medicine box |
| At the open back door | A blow, and a push that came too late | Muddy shoe marks | Who had the door key |
| At the washbasin | A blow from behind | A word the victim wrote on the mirror | Who went to the lost property box |
| Under the fuse box | An electric trap | A note on coloured paper | Who opened the electrician's tool box |

The game does not repeat a storyline until you have played the other four. The lies, alibis, letters and secrets change too.

- **The rules pick the facts.** For each ride the server chooses the murderer, an innocent person who also lies, two people who were together, the storyline, the weapon and the trace. Only the murderer fits every clue.
- **Everybody has a past with somebody.** The five suspects are linked by old stories: unpaid money, a cancelled wedding, a torn letter. Ask one of them who else they know, then hear the other side. These stories raise doubts, but they never prove anything.
- **Sarvam 105B writes the story around them:** who the victim was, who the suspects are, and why each of them had a reason. A story that breaks the rules is refused, and a ready-made one is used.
- **Suspects stick to the case file.** Sarvam first works out what your question is about. The case file then gives the exact answer, and Sarvam says it in that person's own way and language, then translates it into yours. For anything else, they say honestly that they do not know. Asked if they are real, they say that they are AI characters.

Tests build 2,000 random cases over all five storylines and check that exactly one person fits, follow the hints through 300 more to check that they always lead to the murderer, and check that a step gives nothing away before you pay for its hint.

Built for the Sarvam Year-End Hackathon, Open Initiative track.

> **Status: day 5.** Online on Vercel. Full cases were played from boarding to the verdict in English, Hindi and Gujarati, at laptop and phone size, and all five storylines were opened with real Sarvam stories. Voices start 1 to 2 seconds after a question. All 60 phrases were spoken by Bulbul and recognised by Saaras. The first load is about 6 MB. Testers played it on their own phones, and the lag they found is fixed.

## Run it

You need [Node.js](https://nodejs.org) 22.9 or newer and a [Sarvam API key](https://dashboard.sarvam.ai).

```bash
git clone https://github.com/nisargpatel7042lva/sleeper-class.git
cd sleeper-class
npm install
cp .env.example .env    # then paste your key into .env
npm run check           # tries each Sarvam API once
npm start               # http://localhost:3000
```

Phones only allow the microphone on `https` pages, so use the live link on a phone.

`npm run mock` runs the game without a key (no real translation or voice), and `npm test` runs the tests.

### Put it on Vercel

Import the repository on Vercel, add `SARVAM_API_KEY` under Environment Variables, and deploy. `vercel.json` has the rest: the page is served as plain files, and the live part runs as one function in Mumbai, close to Sarvam. To collect the reviews players leave after a case, add `NOTION_API_KEY` and `NOTION_REVIEWS_ID` too. Without them, the game does not ask for a review.

Vercel's free plan ends every live connection after five minutes, and a ride takes longer. So the browser keeps an encrypted copy of its own ride and moves to a new connection in a quiet moment. The same happens when a phone loses its network: what was said or tapped is sent again, and nothing is done twice. Any server can continue from that copy, no database is needed, and nobody can read the murderer's name in it.

## How Sarvam is used

| Step | Sarvam product |
|---|---|
| Write a new story for each ride | Sarvam 105B Conversations |
| Hear the detective | Saaras v4 speech to text |
| Work out what a question is about | Sarvam 105B Conversations |
| Give the answer in the suspect's language | Sarvam 105B Conversations |
| Interpret both ways on the detective's phone | Sarvam 105B Conversations |
| Speak each answer once, in the language you chose to hear, in a woman's or a man's voice | Bulbul v4 Flash |
| Say the phrases to learn, slowly | Bulbul v4 Flash |
| Check how the player says them | Saaras v4 speech to text |
| Translate the clue cards and the hints | Sarvam 105B Conversations |
| Translate every button and message of the page, once (`npm run words`) | Sarvam 105B Conversations |
| Take over if the interpreter fails | Mayura v1 |
| Decide whether a message is safe to pass on, and check free answers by suspects | Sarvam Prism (Decisions API) |

```
your question → Saaras recognises the language → the phone writes it in their language (105B)
             → what is it about? (105B) → case file → answer in their language (105B)
             → Live translation off: Bulbul says that answer
             → Live translation on: 105B translates it, and Bulbul says only the translation
```

**Why a chat model interprets.** Punchlines did not survive the translation API. "I texted my boss *I love you* and he replied *leave not approved*" came out as "he said no". Told to act as a live interpreter, Sarvam 105B Conversations kept the punchline in all three languages we tried it in, and usually answered in under 0.3 seconds.

**Why the safety check asks five questions.** One combined question let requests for phone numbers through. Prism now scores contact details, sexual content, threats, swearing and hate separately, each with its own limit. On 25 lines we had not tuned it on, it got 24 right and missed one Tamil swear word. We later rewrote the threat question so that players can accuse each other of murder: "you killed him, admit it" passes and "I will find you and kill you" is blocked. It still misses veiled threats such as "I know where you live".

The safety check and the translations run at the same time, but nothing is delivered until the check passes. If the check fails to run, the message is not sent.

## Privacy

- Speech and text are sent to Sarvam AI for processing. Your recording is never played to anybody.
- The game server does not save speech, transcripts or names. A ride lives in its memory and is removed about 10 minutes after you leave. Your browser tab keeps an encrypted copy, so that the ride can continue after a lost connection.
- **Reviews are the exception.** If you choose to send one after a case, your detective name, stars, words, language, score, storyline, whether you solved it, and phone or laptop are saved in a private Notion database.
- The live site counts visits with Vercel Web Analytics.
- Messages that look like phone numbers are blocked.

## Code

- `server/stories.js`: the five storylines, the lies, the alibis and the letters
- `server/mystery.js`: the cases, the clues, the suggestions and the proof
- `server/suspects.js`: how a suspect understands a question and answers it
- `server/room.js`: the rules of a ride, and how messages reach everyone
- `server/reviews.js`: saves the reviews that players choose to send
- `server/seal.js`: locks the copy of a ride that the browser keeps
- `server/files.js`: the files the browser may load
- `api/ws.js`: the live part on Vercel
- `server/sarvam.js`: the Sarvam client, and the mock used in tests
- `public/app.js`: the screens: chat, notebook, clue cards and map
- `public/phrases.js`: the phrases to learn, and how two spoken sentences are compared
- `public/scene/scenes.js`: where the body and the clues are in each storyline
- `public/scene/`: the 3D coach, the people and the countryside, with [three.js](https://threejs.org) and no build step
- `public/sound.js`: the train sounds, made in the browser
- `tools/build.js`: collects the page for Vercel, into `dist`
- `tools/pictures.js`: draws the train and the land at the top of the screen, into `public/pictures`
- `tools/words.js`: translates the buttons with Sarvam, into `public/words`

## Credits

- People: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) avatars, MIT licence, converted and made smaller ([licence](public/models/people/LICENSE-ROCKETBOX.md))
- Props and surfaces: [Poly Haven](https://polyhaven.com), CC0
- The scream: [Female Scream 1](https://opengameart.org/content/female-scream-1) by Nocturnal_Vanguard, CC0
- The train at the top of the screen is drawn by `tools/pictures.js`
- Soft shadows in corners: [N8AO](https://github.com/N8python/n8ao), CC0
- Icons: [Lucide](https://lucide.dev), ISC licence ([licence](public/LICENSE-ICONS.txt))
- Fonts: Rozha One and Mukta, SIL Open Font License, from Google Fonts (licences in `public/fonts`)
