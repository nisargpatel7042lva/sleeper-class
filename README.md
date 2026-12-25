# Sleeper Class

**A virtual Indian train where people from different states share a compartment, and everyone speaks their own language.**

You talk in Gujarati. Your co-passengers hear you in Tamil and Bengali. Their replies reach you in Gujarati. The TTE (ticket examiner) keeps the compartment talking with a game: **Jhootha kaun?** Everyone tells a story from home, but one passenger has secretly been told to lie. Question each other, then vote.

![Four passengers and the ticket examiner in a sleeper compartment at dusk](docs/compartment.jpg)

The compartment is a live 3D scene. Passengers look at whoever is talking, wave their hands, and move their mouths to the real Sarvam voice. Outside, the platform gives way to fields, sunset and night as the round goes on. Tap a passenger to accuse them.

Built for the Sarvam Year-End Hackathon, Open Initiative track.

> **Status: day 1.** The game plays from start to finish with real voices, tested with simulated passengers in Hindi, Tamil, Bengali and Gujarati. In those tests a spoken line reached the others in 1.1 to 2.1 seconds. The 3D train is in. Next: three real people on three phones.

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

A ride needs three passengers. To try it alone, open three browser tabs and join with the same ride code. Phones only allow the microphone on `https` pages, so deploy it to play on phones.

`npm run mock` runs the game without a key (no real translation or voice), and `npm test` runs the tests.

## How Sarvam is used

| Step | Sarvam product |
|---|---|
| Hear the passenger | Saaras v4 speech to text |
| Decide whether a message is safe to pass on to strangers | Sarvam Prism (Decisions API) |
| Interpret it for each listener, jokes included | Sarvam 105B Conversations |
| Take over if the interpreter fails | Mayura v1 |
| Speak it in each listener's language | Bulbul v4 Flash |
| The TTE's teasing when a compartment goes quiet | Sarvam 105B Conversations |

```
hold to talk → Saaras → ┬ Prism safety check ┐
                        └ 105B, per language ──┴→ Bulbul, per language → each listener
```

**Why a chat model interprets.** Punchlines did not survive the translation API. "I texted my boss *I love you* and he replied *leave not approved*" came out as "he said no". Told to act as a live interpreter, Sarvam 105B Conversations kept the punchline in all three languages we tried it in, and usually answered in under 0.3 seconds.

**Why the safety check asks five questions.** One combined question let requests for phone numbers through. Prism now scores contact details, sexual content, threats, swearing and hate separately, each with its own limit, so friends can still call each other *buddhu*. On 25 lines we had not tuned it on, it got 24 right and missed one Tamil swear word.

The safety check and the translations run at the same time, but nothing is delivered until the check passes. If the check fails to run, the message is not sent. Every message shows how long each step took.

## Privacy

- Listeners hear a computer voice, never the speaker's recording.
- This app does not write speech, transcripts or names to disk. A ride lives in memory and is removed about 10 minutes after the last activity once everyone has gone.
- Speech and text are sent to Sarvam AI for processing.
- Messages that look like phone numbers are blocked.

## Code

- `server/room.js`: the rules of a ride, and how one message reaches everyone
- `server/sarvam.js`: the Sarvam client, and the mock used in tests
- `server/script.js`: the TTE's lines and the story topics
- `public/app.js`: the web page: voice, speech bubbles and buttons
- `public/scene/`: the 3D train, scenery and passengers, all built from code with [three.js](https://threejs.org) (no model files, no build step). Without WebGL the page falls back to a plain chat.
- `public/sound.js`: the train sounds, made in the browser
