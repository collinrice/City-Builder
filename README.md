# Cornerstone

A turn-based city builder for iPhone, played in portrait. You and one to three rival mayors share a clouded map and race for its land. Place every building by hand, mind what stands next to what, and have the most points after 30 turns. A game takes 15 to 25 minutes, saves after every move, and works offline.

## Put it on an iPhone

1. Make this repo public, or use a paid GitHub plan. Then, in **Settings → Pages**, set **Source** to **GitHub Actions**. This is only needed once.
2. Push to `main`. The workflow tests, builds and publishes the game to `https://collinrice.github.io/City-Builder/`.
3. Open that link in Safari, tap **Share**, then **Add to Home Screen**.

After an update, the new version appears the second time the app is opened.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game locally |
| `npm test` | Checks the rules, maps, rivals and saving |
| `npm run build` | Builds the site into `dist/` |
| `npm run simulate -- 200` | Has rivals play 200 games and prints the balance |
| `npx vite-node tools/tune.ts 300` | Lets rivals play each other for 300 seconds to find better weights |
| `npx vite-node tools/trace.ts 4 2` | Prints game 4 with 2 players, turn by turn |

- `src/game/` holds the rules, maps, rivals and saving. Prices, texts, ideas and mayors are in `content.ts`.
- `src/scene/` draws the map with three.js. Every model is built in code in `models.ts` and `terrain.ts`.
- `src/ui/` holds the build bar, panels and the numbers on the map.
- `tools/make-assets.mjs` redraws the app icon and launch screens. `tools/make-demo.ts` makes the city behind the title.

## How the rivals think

Rivals follow the same rules as you, see only what they have explored, and get no extra coins at any difficulty. For every possible move they estimate the points it adds by the last turn, then pick the best for the money. The weights in `src/game/weights.json` come from thousands of games against themselves. Easy and Normal add misjudgment to the same thinking.
