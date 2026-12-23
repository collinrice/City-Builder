# Cornerstone

A turn-based city builder for iPhone, played in portrait. Send a scout to open villages, connect them with roads, and place every building by hand. Towns grow row by row, on the side you choose. Each goal you meet adds turns to the clock and earns stars. 10 stars win, and the game goes on until the clock runs out. A game saves after every move, and works offline.

## Put it on an iPhone

1. Make this repo public, or use a paid GitHub plan. Then, in **Settings → Pages**, set **Source** to **GitHub Actions**. This is only needed once.
2. Push to `main`. The workflow tests, builds and publishes the game to `https://collinrice.github.io/City-Builder/`.
3. Open that link in Safari, tap **Share**, then **Add to Home Screen**.

After an update, the new version appears the second time the app is opened.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game locally |
| `npm test` | Checks the rules, maps, goals and saving |
| `npm run build` | Builds the site into `dist/` |
| `npm run simulate -- normal bold 48` | Has a test player play 48 games in one style and prints how they went. Leave out the words to run every level and style |

- `src/game/` holds the rules, maps, goals and saving. Prices, texts, ideas and mayors are in `content.ts`.
- `src/scene/` draws the map with three.js. Every model is built in code in `models.ts` and `terrain.ts`.
- `src/ui/` holds the build bar, panels and the numbers on the map.
- `tools/make-assets.mjs` redraws the app icon and launch screens. `tools/make-demo.ts` makes the city behind the title.

## The test player

`tools/bot.ts` plays whole games by the same rules as you. It looks one move ahead and can lean towards many towns, few big towns, or money. How much goals ask for (`ask` in `rules.ts`) was set from its games.
