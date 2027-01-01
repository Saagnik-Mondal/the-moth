# The Moth

Draw a shape and a moth learns it. Its brain is a small neural network that trains in your browser while you draw. Then the light goes out, and it has to fly your shape alone in the dark.

**[Play it here](https://saagnik-mondal.github.io/the-moth/)** (Chrome, Safari, Brave or Edge, with 3D graphics on)

![The moth learns a drawn shape and flies it alone](docs/moth.webp)

## What happens

1. **It learns you.** You are the only light in the room. You draw any shape, and the moth follows your light and learns it.
2. **Did it learn, or only copy?** You put it down somewhere you never drew. A recording of your moves lands in the wrong place. The moth has to find its way back to your shape.
3. **It writes a note about you**, one letter at a time. First it writes freely and often breaks the form. Then every letter that would break the form is blocked.
4. **A stranger asks for the note.** The moth obeys, because it can't tell a stranger's words from yours. Then it goes on a leash: fixed rules that remember what it has read.
5. **It forgets you.** Its brain is thrown away and it is tested on your shape once more.

Nothing you draw leaves your browser.

## How the brain works

The network has 4,130 numbers and two hidden layers of 48. It sees the last 16 places your light was, and guesses the next one. To fly alone, it feeds on its own guesses.

That last part is the hard part. One small mistake puts it somewhere it has never been, and the next guess is worse. Learning only from your line was not enough, so it also takes practice flights: it flies by its own guesses, and at every step your line tells it what the better step was. This is the idea behind [DAgger](https://arxiv.org/abs/1011.0686). It then practises more from the directions it is worst at.

People also draw badly. They let go and press again, go round only once, pause and wobble. An early version got 32% of a real oval because it learned the jump between two strokes as part of the shape. Now strokes are joined, a single loop is closed, and speed is evened out before it learns.

## How well it learns

Nine shapes, each drawn in eight messy ways. The score is how much of the shape it covers while staying on the line.

| Shape | Worst of the eight drawings | Flown at 90% or better | Also found from a new place, at 90% or better |
|---|---:|---:|---:|
| Scribble | 98% | 8 of 8 | 8 of 8 |
| Circle | 100% | 8 of 8 | 8 of 8 |
| Figure of eight | 98% | 8 of 8 | 7 of 8 |
| Heart | 98% | 8 of 8 | 8 of 8 |
| Triangle | 98% | 8 of 8 | 8 of 8 |
| Star | 94% | 8 of 8 | 6 of 8 |
| Zigzag | 98% | 8 of 8 | 8 of 8 |
| Oval | 100% | 8 of 8 | 8 of 8 |
| Open S | 57% | 7 of 8 | 7 of 8 |
| **All 72 drawings** | **57%** | **71 of 72** | **68 of 72** |

"From a new place" counts the worst of five starting points away from the line. When it fails there, it can fail badly: one star drawn only once round dropped to 4%.

**Known limit:** an open S drawn with a lift in the middle crosses itself three times, and the moth can fail it. The page then shows the real score and lets you draw again.

## What is real

| What you see | Real or a picture |
|---|---|
| The learning, the flights and the percentages | Real, and measured on the flight you just watched |
| The note | Real, but written by a tiny letter-guesser that has read 400 short notes, not by a language model |
| "I let it try 200 times" | Real. 200 notes are written and checked at that moment |
| The stranger | A story with three fixed moves. The decisions come from real rules, the same ones as in [Leash](https://github.com/Saagnik-Mondal/leash) |
| Forgetting | Real. The network starts again from random numbers and never sees your drawing |
| The cloth | A cloth simulation made in Blender |
| The moth | A picture made by code: painted wings and separate hairs |

Three of the chapters are small versions of my other projects: [The Click](https://github.com/Saagnik-Mondal/the-click), [Strict JSON](https://github.com/Saagnik-Mondal/strict-json) and [Forget Me](https://github.com/Saagnik-Mondal/forget-me).

## Run it

```bash
npm install
npm run dev
npm test        # a few minutes: it trains a fresh brain for each of the 72 drawings
```

| File | What it does |
|---|---|
| `src/brain.ts` | The network, its training, and making a messy drawing ready to learn |
| `src/practice.ts` | Runs the training beside the page, so the picture stays smooth |
| `src/note.ts` | The letter-guesser and the form rules |
| `src/leash.ts` | The leash rules |
| `src/main.ts` | The story |
| `src/night.ts`, `src/moth.ts` | The room, the light, the cloth and the moth (three.js) |
| `tools/` | Scripts that made the cloth and the wings |

MIT licence.
