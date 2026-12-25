# Sleeper Class

**A murder mystery on an Indian night train, where strangers from different states share a compartment and everyone speaks their own language.**

You talk in Gujarati. Your co-passengers hear you in Tamil and Bengali. Their replies reach you in Gujarati. And one of you is a murderer.

![Passengers gasp at a hand hanging from the upper berth, which is wrapped in crime scene tape](docs/crime.jpg)

## The game

1. **The night train leaves.** A storm starts, the lights fail, and somebody screams.
2. **Secret cards.** Everyone gets a role, a silly motive, something suspicious about themselves, and something they saw. One card says: you are the murderer.
3. **Alibis.** The TTE (ticket examiner) turns detective and questions each passenger in turn.
4. **Three clues.** After each one, question each other out loud. The murderer matches all three clues, and an innocent passenger matches only one.
5. **Point your finger.** Vote, and find out at dawn.

Nobody can solve it alone. Each passenger saw things that nobody else can report, so people have to talk, across languages. A test checks that every case can be solved by sharing what the innocent passengers saw.

**Not enough people?** AI passengers fill the empty berths. They are always labelled as AI, they are told only their own secret card, and a Prism check stops them from ever claiming to be human. Real passengers take their place as they join.

The compartment is a live 3D scene. Passengers look at whoever is talking, wave their hands, and move their mouths to the real Sarvam voice. Tap a passenger to accuse them.

Built for the Sarvam Year-End Hackathon, Open Initiative track.

> **Status: day 1.** The mystery plays from start to finish with real voices, tested with one player and two AI passengers in English and Gujarati. In those rounds a line usually reached the others in 1.5 to 2.6 seconds. Next: three real people on three phones.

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

To try it alone, board the train and choose "Add AI passengers". Phones only allow the microphone on `https` pages, so deploy it to play on phones.

`npm run mock` runs the game without a key (no real translation or voice), and `npm test` runs the tests.

## How Sarvam is used

| Step | Sarvam product |
|---|---|
| Hear the passenger | Saaras v4 speech to text |
| Decide whether a message is safe to pass on to strangers | Sarvam Prism (Decisions API) |
| Interpret it for each listener, jokes included | Sarvam 105B Conversations |
| Take over if the interpreter fails | Mayura v1 |
| Speak it in each listener's language | Bulbul v4 Flash |
| Play the AI passengers, who lie, accuse and answer questions | Sarvam 105B Conversations |
| Stop an AI passenger from claiming to be human | Sarvam Prism (Decisions API) |
| The TTE's teasing when a compartment goes quiet | Sarvam 105B Conversations |

```
hold to talk → Saaras → ┬ Prism safety check ┐
                        └ 105B, per language ──┴→ Bulbul, per language → each listener
```

**Why a chat model interprets.** Punchlines did not survive the translation API. "I texted my boss *I love you* and he replied *leave not approved*" came out as "he said no". Told to act as a live interpreter, Sarvam 105B Conversations kept the punchline in all three languages we tried it in, and usually answered in under 0.3 seconds.

**Why the safety check asks five questions.** One combined question let requests for phone numbers through. Prism now scores contact details, sexual content, threats, swearing and hate separately, each with its own limit, so friends can still call each other *buddhu*. On 25 lines we had not tuned it on, it got 24 right and missed one Tamil swear word. We later rewrote the threat question so that players can accuse each other of murder: "you killed him, admit it" passes and "I will find you and kill you" is blocked. It still misses veiled threats such as "I know where you live".

The safety check and the translations run at the same time, but nothing is delivered until the check passes. If the check fails to run, the message is not sent. Every message shows how long each step took.

## Privacy

- Listeners hear a computer voice, never the speaker's recording.
- This app does not write speech, transcripts or names to disk. A ride lives in memory and is removed about 10 minutes after the last activity once everyone has gone.
- Speech and text are sent to Sarvam AI for processing.
- Messages that look like phone numbers are blocked.

## Code

- `server/room.js`: the rules of a ride, and how one message reaches everyone
- `server/sarvam.js`: the Sarvam client, and the mock used in tests
- `server/mystery.js`: the murder cases, the clues, and who saw what
- `server/cast.js`: the AI passengers
- `public/app.js`: the web page: voice, speech bubbles and buttons
- `public/scene/`: the 3D train, storm, crime scene and passengers, all built from code with [three.js](https://threejs.org) (no model files, no build step). Without WebGL the page falls back to a plain chat.
- `public/sound.js`: the train sounds, made in the browser
