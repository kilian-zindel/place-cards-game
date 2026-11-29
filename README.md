# Place Cards

A seating-plan roguelike, hand-drawn in ink and red pencil.

You're the wedding planner. Seat the guests, tap the glass, and one joke travels round the table. Each guest does their bit: Nan laughs twice, Uncle Clive repeats it louder, Derek talks about his boat. You never tell the joke. You only decide who sits next to whom.

## How to play

- Drag place cards between the chairs and the bar, then tap the wine glass to serve.
- A wedding has three courses. Between courses you get a couple of moves, and the menu changes the table: a late arrival, pudding going the other way round, two chairs off dancing...
- Guests ringed in red pencil have to be seated. Put them where they'll do the least harm.
- Some guests have history. Watch their faces.
- Reach the laugh target to pass each wedding. After each one, hire a helper or a trick from the Little Black Book.
- Four weddings make a run. Every run rolls new guest lists and new relationships, and you unlock new guests by doing what they reward.

Click once to start the sound. The note in the top corner mutes it.

## Running locally

Plain static files with no build step and no dependencies. Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
```

## Development

```sh
node test/rules.test.js     # rules engine tests
node tools/balance-sim.js   # balance report: simulated players over 200 seeded runs
```

- `index.html?seed=1234` starts a specific run.
- `index.html?dev` opens canned scenes for every guest, trick, twist and relationship.
- `dev/audio-test.html` auditions the music and sound effects.

| File | What it does |
|---|---|
| `rules.js` | Pure, deterministic rules engine: guests, relationships, twists, scoring, run generation. All balance numbers are in `TUNE`. |
| `game.js` | Canvas rendering, the hand-drawn ink style, drag and drop, and playback of the rules' event list. |
| `audio.js` | Generative WebAudio function-room band (a waltz in F) and every sound effect. No samples. |
| `profile.js` | Unlocks and tutorial progress in `localStorage`. |

Fonts: [IM Fell English](https://fonts.google.com/specimen/IM+Fell+English) and [Kalam](https://fonts.google.com/specimen/Kalam), via Google Fonts.
