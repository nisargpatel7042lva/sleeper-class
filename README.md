# Sleeper Class

**A murder mystery on an Indian night train. You are the detective, and you can question everyone in your own language.**

Walk through the coach, search it, and question five passengers in Hindi, Gujarati, Tamil or eight other languages. Find the murderer before the train reaches the next station.

![Questioning a passenger in Hindi, with tappable questions and a microphone button](docs/questioning.jpg)

## The game

1. **Look around.** You start in a sleeper coach that you can walk through, alone or with up to three friends.
2. **The lights go out.** For six minutes the train is dark. When the lights come back, a passenger is dead.
3. **Investigate.** You have ten minutes until the next station. Search the body, the bags, the pantry and the fuse box. Question the five suspects by voice, by typing, or by tapping a question.
4. **Follow the cards.** Every find becomes a clue card in your notebook. A card in the corner always suggests what to try next, and can walk you there.
5. **Accuse somebody.** You get one try. Then the case file shows who did it and how the clues prove it.

Friends share one notebook. Each of them can speak a different language, and everyone hears the others in their own.

![The sleeper coach, with a passenger on a lower berth](docs/coach.jpg)

### A new case every ride that can always be solved

- **The rules pick the facts.** For each ride the server chooses the murderer, an innocent person who also lies, two people who were together, the weapon and the trace on the body. Only the murderer fits every clue.
- **Sarvam 105B writes the story around them:** who the victim was, who the suspects are, and why each of them had a reason. A story that breaks the rules is refused, and a ready-made one is used.
- **Suspects stick to the case file.** Sarvam first works out what your question is about. The case file then gives the exact answer, and Sarvam says it in that person's own way and in your language. For anything else, they say honestly that they do not know. Asked if they are real, they say that they are AI characters.

Tests build 2,000 random cases and check that exactly one person fits, and follow the suggestion cards through 300 more to check that they always lead to the murderer.

Built for the Sarvam Year-End Hackathon, Open Initiative track.

> **Status: day 1.** Full rides played with real Sarvam answers in Hindi and Gujarati, on a laptop screen and at phone size. Next: several real people on real phones.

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

You can play alone. Phones only allow the microphone on `https` pages, so deploy it to play on phones.

`npm run mock` runs the game without a key (no real translation or voice), and `npm test` runs the tests.

## How Sarvam is used

| Step | Sarvam product |
|---|---|
| Write a new story for each ride | Sarvam 105B Conversations |
| Hear the detective | Saaras v4 speech to text |
| Work out what a question is about | Sarvam 105B Conversations |
| Give the suspect's answer in the detective's language | Sarvam 105B Conversations |
| Speak it, in a woman's or a man's voice | Bulbul v4 Flash |
| Translate the clue cards, the suggestions and what friends say | Sarvam 105B Conversations |
| Take over if the interpreter fails | Mayura v1 |
| Decide whether a message is safe to pass on, and check free answers by suspects | Sarvam Prism (Decisions API) |

```
your question → Saaras → what is it about? (105B) → case file → 105B, in character → Bulbul → you
```

**Why a chat model interprets.** Punchlines did not survive the translation API. "I texted my boss *I love you* and he replied *leave not approved*" came out as "he said no". Told to act as a live interpreter, Sarvam 105B Conversations kept the punchline in all three languages we tried it in, and usually answered in under 0.3 seconds.

**Why the safety check asks five questions.** One combined question let requests for phone numbers through. Prism now scores contact details, sexual content, threats, swearing and hate separately, each with its own limit, so friends can still call each other *buddhu*. On 25 lines we had not tuned it on, it got 24 right and missed one Tamil swear word. We later rewrote the threat question so that players can accuse each other of murder: "you killed him, admit it" passes and "I will find you and kill you" is blocked. It still misses veiled threats such as "I know where you live".

The safety check and the translations run at the same time, but nothing is delivered until the check passes. If the check fails to run, the message is not sent.

## Privacy

- Listeners hear a computer voice, never the speaker's recording.
- This app does not write speech, transcripts or names to disk. A ride lives in memory and is removed about 10 minutes after the last activity once everyone has gone.
- Speech and text are sent to Sarvam AI for processing.
- Messages that look like phone numbers are blocked.

## Code

- `server/mystery.js`: the cases, the clues, the suggestions and the proof
- `server/suspects.js`: how a suspect understands a question and answers it
- `server/room.js`: the rules of a ride, and how messages reach everyone
- `server/sarvam.js`: the Sarvam client, and the mock used in tests
- `public/app.js`: the screens: chat, notebook, clue cards and map
- `public/scene/`: the 3D coach, the people and the countryside, with [three.js](https://threejs.org) and no build step
- `public/sound.js`: the train sounds, made in the browser

## Credits

- People: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) avatars, MIT licence, converted and made smaller ([licence](public/models/people/LICENSE-ROCKETBOX.md))
- Props and surfaces: [Poly Haven](https://polyhaven.com), CC0
- Soft shadows in corners: [N8AO](https://github.com/N8python/n8ao), CC0
- Icons: [Lucide](https://lucide.dev), ISC licence ([licence](public/LICENSE-ICONS.txt))
- Fonts: Rozha One and Mukta, SIL Open Font License, from Google Fonts (licences in `public/fonts`)
