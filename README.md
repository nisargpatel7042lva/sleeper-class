# Sleeper Class

**A virtual Indian train where people from different states share a compartment, and everyone speaks their own language.**

You talk in Gujarati. Your co-passengers hear you in Tamil and Bengali. Their replies reach you in Gujarati. The TTE (ticket examiner) keeps the compartment talking with a game: **Jhootha kaun?** Everyone tells a story from home, but one passenger has secretly been told to lie. Question each other, then vote.

Built for the Sarvam Year-End Hackathon, Open Initiative track.

> **Status: day 1.** The game plays from start to finish in mock mode, with automated tests. Next we test it with real voices on three phones, then build the train itself.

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
| Translate it casually for each listener | Mayura v1 |
| Speak it in each listener's language | Bulbul v4 Flash |
| The TTE's teasing when a compartment goes quiet | Sarvam 105B Conversations |

```
hold to talk → Saaras → ┬ Prism safety check ┐
                        └ Mayura, per language ┴→ Bulbul, per language → each listener
```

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
- `public/`: the web page, with no build step
