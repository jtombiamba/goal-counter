# Goal Counter

A simple offline-first **5v5 football score tracker** as a Progressive Web App.
Track goals during casual 5v5 games (up to 2 substitutes per team), keep the
screen awake while a game is live, and store history locally in a real SQLite
database — no server required.

## Features

- Manage a roster of players (add / rename / delete).
- Configure a game: 5 starters + up to 2 substitutes per team.
- Live score with big `+` / `−` buttons per team.
- **Screen stays awake** during a live game (Screen Wake Lock API).
- Reset the score to 0–0 without losing the game (logged as a `reset` event).
- End the game and persist the final result + full event log.
- Browse past games and their summaries.
- Shareable via URL; installable on Android, iOS, and desktop.

## Tech stack

| Concern | Choice |
|---|---|
| Language | TypeScript |
| Bundler | Vite |
| UI | Vanilla TS + CSS (no framework) |
| Database | `@sqlite.org/sqlite-wasm` persisted via OPFS (runs in a Web Worker) |
| Offline / install | `vite-plugin-pwa` (Workbox) |
| Wake lock | Native Screen Wake Lock API |

## Development

```bash
npm install
npm run dev        # start the dev server (localhost)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

> `navigator.wakeLock` and PWA installation require a secure context. The dev
> server sets the required `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy`
> headers automatically. On a real phone, use an HTTPS tunnel (Cloudflare Tunnel,
> ngrok) or a staging deployment rather than a raw LAN IP.

## Architecture

- The SQLite database runs inside a **Web Worker** (`src/db/worker.ts`) because
  OPFS sync access handles are only available in workers.
- The main thread talks to it over a small promise-based RPC
  (`src/db/client.ts`).
- Schema lives in `src/db/migrations.ts` and is versioned via `PRAGMA user_version`.

```
src/
  main.ts               # bootstrap + global visibilitychange wake-lock handling
  wakeLock.ts           # acquire / release / toggle
  sw-register.ts        # service worker registration
  db/
    init.ts             # sqlite-wasm + OPFS init
    migrations.ts       # versioned schema
    players.ts          # player CRUD (worker-side)
    games.ts            # create/end/list games (worker-side)
    events.ts           # goal events + score updates (worker-side)
    worker.ts           # worker entry + RPC dispatch
    client.ts           # main-thread RPC client + typed API
    types.ts            # shared types
  state/
    activeGame.ts       # in-memory cache of the running game
  ui/
    router.ts           # hash-based router
    home.ts, players.ts, setup.ts, live.ts,
    summary.ts, history.ts, share.ts, install.ts
```

## Deployment

The build output is static, so any HTTPS static host works. **OPFS requires the
`Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers**, which
are already emitted by the `public/_headers` file for Cloudflare Pages and
Netlify:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

> GitHub Pages does not allow custom headers, so OPFS persistence will not work
> there. Use Cloudflare Pages or Netlify instead.

For Kubernetes + Cloudflare Tunnel deployment (Docker image built by CI, Helm
chart, host-side cloudflared), see [`deploy/README.md`](deploy/README.md).

## Notes

- Data is stored per-device in OPFS. Sharing the URL shares the app, not the
  game data. Clearing browser site data deletes the local database.
- A shared live scoreboard across phones is intentionally out of scope for v1.

See [`docs/plan_goal_counter_5_5_Football.md`](docs/plan_goal_counter_5_5_Football.md)
for the full plan.
