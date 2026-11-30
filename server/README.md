# Ballet l Ba7er — rooms server

Multiplayer rooms for the game. Each room code (`SAIDA-K423`) is its own
Cloudflare **Durable Object** that runs the shared sea with the game's own
`physics.js` (waves + tile sim): players lay tiles, the room confirms them,
erodes them, and tells everyone what the sea took. Players see each other walk
about. The game itself stays on GitHub Pages; only this server runs on
Cloudflare.

- `src/index.js` — the Worker (`/new`, `/room/<CODE>`) and the `Room` object
- `src/land.js` — sea cells that are land (castle islet, causeway, Ziri), made
  by `tools/land.mjs` from the built game; re-run it if those move
- `src/gen/physics.js` — generated from `../physics.js` by `tools/gen.mjs`
  (every `dev` / `deploy` regenerates it, so the server never drifts from the game)

Rooms hold up to 8 players. A room's sea lives while the room is in memory;
when everyone has left and Cloudflare evicts it, the next visitor starts fresh.

## Try it locally

```sh
cd server && npm install
npm run dev                      # room server on ws://localhost:8787
```

With the game's local preview on :8765, open in two windows:
`http://localhost:8765/?room=SAIDA-TEST&server=ws://localhost:8787`

## Deploy (once)

1. Make a free Cloudflare account.
2. `cd server && npx wrangler login` — authorise in the browser.
3. `npm run deploy` — prints `https://blb-rooms.<your-subdomain>.workers.dev`.
4. In `../rooms.js`, set `DEFAULT_SERVER` to `wss://blb-rooms.<your-subdomain>.workers.dev`,
   rebuild (`../build.sh`) and push. The **Ma3 el shabeb** menu button then
   appears for everyone.

Wrangler 4.86 is pinned because newer versions need Node 22.
