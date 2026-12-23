# Cornerstone

A turn-based city builder for iPhone, played in portrait. Build roads to villages, place every building by hand, and grow your towns fast enough to meet a new target every 5 turns, for 20 turns. A game saves after every move, and works offline.

## Put it on an iPhone

1. Make this repo public, or use a paid GitHub plan. Then, in **Settings → Pages**, set **Source** to **GitHub Actions**. This is only needed once.
2. Push to `main`. The workflow tests, builds and publishes the game to `https://collinrice.github.io/City-Builder/`.
3. Open that link in Safari, tap **Share**, then **Add to Home Screen**.

After an update, the new version appears the second time the app is opened.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game locally |
| `npm test` | Checks the rules, maps, targets and saving |
| `npm run build` | Builds the site into `dist/` |
| `npm run simulate -- 48` | Has a test player play 48 games per row and prints how many it wins |
| `npx vite-node tools/trace.ts 4 2` | Prints game 4 with 2 players, turn by turn |

- `src/game/` holds the rules, maps, targets and saving. Prices, texts, ideas and mayors are in `content.ts`.
- `src/scene/` draws the map with three.js. Every model is built in code in `models.ts` and `terrain.ts`.
- `src/ui/` holds the build bar, panels and the numbers on the map.
- `tools/make-assets.mjs` redraws the app icon and launch screens. `tools/make-demo.ts` makes the city behind the title.

## The test player

`tools/bot.ts` plays whole games by the same rules as you. It looks one move ahead and can lean towards many towns, few big towns, or money. The amounts that targets ask for (`ASK` in `rules.ts`) were set from its games.
