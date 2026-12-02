# Goal Counter — 5v5 Football Score Tracker

A simple offline-first app to track goals during casual 5v5 football games (with up to 2 substitutes per team), launched from Chrome. Stores game history locally in a SQLite database. The screen stays awake during a live game, and the app is shareable as a URL so anyone can install and use it on their phone.

---

## 1. Overview

- **Platform:** Progressive Web App (PWA) running in Chrome — installable from the address bar ("Install Goal Counter").
  - *Why not a Chrome App?* Chrome Apps were deprecated and removed in 2022. A Manifest V3 extension is an alternative, but a PWA is simpler, more portable, and works offline. If you truly want an extension, the same UI/DB layer can be wrapped in `manifest.json` with a full-page `chrome_url_overrides` — the plan below stays identical.
- **Storage:** SQLite compiled to WebAssembly (`@sqlite.org/sqlite-wasm`) persisted via **OPFS** (Origin Private File System). This gives real SQL persistence across sessions with no server.
- **Distribution:** Deployed as a static site on HTTPS. Anyone with the URL can open it in Chrome on Android, Safari on iOS, or a desktop browser, and install it to their home screen / desktop.
- **State:** Vanilla TypeScript + Vite. No framework required — the UI is small.

### Goals
- Manage a roster of players.
- Configure a game: pick starters and substitutes for Team A and Team B.
- Track live score with `+` / `−` per team.
- **Keep the phone screen awake while the Live Game screen is open.**
- Reset the score to 0–0 without losing the game.
- End the game and persist final result + full event log.
- Browse past games and per-player stats.
- **Be shareable via a URL so other people can launch and install the app on their own phones.**

### Non-goals (v1)
- Cloud sync / accounts.
- **Real-time shared scoreboard between multiple phones** (each phone has its own local database; see §6).
- Timer / match clock.
- Advanced football rules (offside, cards, etc.).
- Multi-device support beyond installing the same PWA on multiple devices.

---

## 2. Tech Stack

| Concern            | Choice                                        | Notes                                             |
|--------------------|-----------------------------------------------|---------------------------------------------------|
| Language           | TypeScript                                    |                                                   |
| Bundler            | Vite                                          | Fast dev + simple PWA plugin                      |
| UI                 | Vanilla TS + CSS                              | No framework needed                               |
| DB                 | `@sqlite.org/sqlite-wasm` + OPFS              | True SQLite file in browser storage               |
| Offline / install  | `vite-plugin-pwa` (Workbox)                   | Service worker caches all assets                  |
| Screen wake lock   | Native **Screen Wake Lock API**               | `navigator.wakeLock.request('screen')` — no library |
| Hosting            | Cloudflare Pages / Netlify / GitHub Pages     | Free HTTPS static hosting                         |
| Linting            | ESLint + Prettier                             | Optional                                          |

> If OPFS isn't available (older Chrome), fall back to `sql.js` with IndexedDB persistence. Detect via `navigator.storage.getDirectory`.

---

## 3. Data Model

```sql
-- Roster (persists across games)
CREATE TABLE players (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL UNIQUE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- One row per game
CREATE TABLE games (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  ended_at     TEXT,
  status       TEXT    NOT NULL DEFAULT 'in_progress', -- in_progress | finished
  team_a_score INTEGER NOT NULL DEFAULT 0,
  team_b_score INTEGER NOT NULL DEFAULT 0
);

-- Who played on which team in a given game
CREATE TABLE game_players (
  game_id       INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  player_id     INTEGER NOT NULL REFERENCES players(id),
  team          TEXT    NOT NULL CHECK (team IN ('A','B')),
  is_substitute INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (game_id, player_id)
);

-- Append-only event log (every +/- and reset)
CREATE TABLE goal_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id    INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  team       TEXT    NOT NULL CHECK (team IN ('A','B')),
  delta      INTEGER NOT NULL,           -- +1 for goal, -1 for undo
  player_id  INTEGER REFERENCES players(id), -- nullable (quick tap without scorer)
  event_type TEXT    NOT NULL DEFAULT 'goal', -- goal | reset
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_events_game ON goal_events(game_id, created_at);
CREATE INDEX idx_games_started ON games(started_at DESC);
```

**Design notes**
- `games.team_a_score` / `team_b_score` are the *current* running scores, updated in the same transaction as each `goal_events` insert. Deriving the score from `SUM(delta)` is possible but slow on long histories and awkward with resets — the denormalized columns are simpler and always auditable via events.
- The `−` button inserts a `delta = -1` event and decrements the running score. It is **blocked when the score is already 0**.
- **Reset** sets both scores to `0` and inserts a `reset` event so the history shows when it happened. If you'd rather keep reset scores separate from real goals, tag the reset with `event_type='reset'` and filter accordingly in stats.

---

## 4. Screens & User Flows

### 4.1 Home / Dashboard
- Buttons: **New Game**, **Players**, **History**, **Share / Install**.
- Shows the current active game (if any) so you can resume.

### 4.2 Players screen
- List of players with inline edit/delete.
- Add-player input (name, unique).
- Delete is soft-warned if the player is used in past games (keep row, just hide from roster — or disallow).

### 4.3 New Game setup
1. Pick Team A players from roster: up to **5 starters + 2 substitutes**.
2. Same for Team B.
3. Validation: each team must have ≥ 5 players; substitutes ≤ 2.
4. **Start Game** → creates `games` row, `game_players` rows, **requests the screen wake lock**, navigates to Live screen.

### 4.4 Live Game screen (the main one)
```
┌──────────────────────────────────────────┐
│  Team A            vs            Team B  │
│   3                               2     │
│  [ − ]  [ + ]                [ + ]  [ − ]│
├──────────────────────────────────────────┤
│  Roster A                Roster B        │
│  (5 + subs)              (5 + subs)      │
├──────────────────────────────────────────┤
│  [ Reset Score ]      [ End Game ]       │
│  ● Screen stays on  [ Turn off ]         │
└──────────────────────────────────────────┘
```
- Big `+` / `−` buttons per team (thumb-friendly, no accidental taps).
- Optional (v1.1): tapping `+` opens a small player picker to attribute the goal. Skip for now — spec asks for team-level only.
- **Reset Score** → confirm dialog → scores to 0–0, keeps players, logs a `reset` event. **Does not release the wake lock** (the game is still running).
- **End Game** → confirm dialog → **releases the wake lock** → sets `ended_at` + `status='finished'` → navigates to Summary.
- Live score and wake-lock state are persisted on every change, so closing the tab is safe.
- Optional: "Undo last goal" banner for convenience (equivalent to pressing `−` on the scoring team).

### 4.5 Game Summary
- Final score, teams, list of goal events with timestamps.
- **New Game** and **Back to Home**.

### 4.6 History
- List of past games (date, teams, score).
- Tap a game to see the summary/event log.
- Simple per-player stats: games played, goals (once player attribution exists; otherwise omit).

### 4.7 Share / Install screen
- Shows the public app URL and a **Share** button (`navigator.share` when available, otherwise copy-to-clipboard).
- A **QR code** of the URL for quick phone access from a desktop.
- Platform-aware install instructions:
  - **Android Chrome:** show an "Install app" button that triggers the saved `beforeinstallprompt` event; otherwise explain the ⋮ → "Install app" menu.
  - **iOS Safari:** explain Share → **Add to Home Screen** (iOS does not expose `beforeinstallprompt`).
  - **Desktop Chrome/Edge:** explain the install icon in the address bar.
- A small note: *“Each phone keeps its own local stats. Sharing the link shares the app, not the game data.”*

---

## 5. Screen Wake Lock

### 5.1 Goal
When the Live Game screen is active, the phone screen must not dim or lock, so the score is always visible on the sideline.

### 5.2 API
```ts
let wakeLock: WakeLockSentinel | null = null;

async function acquireWakeLock() {
  if (!('wakeLock' in navigator)) return false;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => {
      wakeLock = null;
    });
    return true;
  } catch (err) {
    // Low battery, power-saving mode, document not visible, etc.
    return false;
  }
}

async function releaseWakeLock() {
  if (wakeLock) {
    await wakeLock.release();
    wakeLock = null;
  }
}
```

### 5.3 Behaviour
| Event | Action |
|---|---|
| **Start Game** (user gesture) | Request wake lock; hide the toggle if unsupported |
| **Resume active game** | Show a "Keep screen on" button; request on tap (some browsers require a gesture after reload) |
| **Live screen becomes visible again** (`visibilitychange`) | If game is in progress and the user previously enabled it, re-request the lock (locks are auto-released when the document is hidden) |
| **End Game** | Release the lock |
| **User toggles "Turn off"** | Release the lock; remember the preference for this game |
| **User toggles back on** | Re-request the lock |
| **Wake Lock unsupported** | Hide the toggle; show a one-time note "Screen may dim automatically on this browser" |
| **Request rejected** | Show a small inline warning; do not block scoring |

### 5.4 Browser support
- **Chrome Android 84+** — supported.[reference:0]
- **Safari desktop 16.4+** — supported.[reference:1]
- **Safari on iOS 18.4+** — supported; iOS 16.4–18.3 is partial.[reference:2]
- Requires a **secure context (HTTPS)** — which is already required for PWA installation and OPFS persistence.[reference:3]

### 5.5 UX
- Always show a small indicator on the Live screen: `● Screen stays on` when the lock is held, and a toggle to turn it off (useful to save battery).
- If the lock cannot be acquired, show `Screen may dim` instead of failing silently.
- Do **not** use the old silent-audio hack; it is unreliable, drains battery, and is unnecessary for modern targets.

---

## 6. Distribution & Sharing

### 6.1 Core idea
The app is a **static PWA**. Deploy the built `dist/` folder to any free HTTPS host. The resulting URL is the thing you share. Anyone can open it in a browser and install it to their phone; no app store, no build tools on their side.

### 6.2 Hosting options (all work with `vite-plugin-pwa`)
- **Cloudflare Pages** — free, global CDN, simple Git integration.
- **Netlify** — free tier, straightforward SPA redirects.
- **GitHub Pages** — free; use the official Actions workflow.
- **Vercel** — free hobby tier.

The build output is static, so no server runtime is required.

### 6.3 Installability requirements
- Served over **HTTPS** (or `localhost` during development).
- A valid **web app manifest** with `name`, `short_name`, `start_url`, `display: "standalone"`, `theme_color`, `background_color`, and 192 px + 512 px icons.
- A registered **service worker**. On Android, Chrome still requires a service worker with a `fetch` handler to offer the full install prompt / WebAPK; a minimal no-op fetch handler is enough.[reference:4]
- `vite-plugin-pwa` generates the manifest and service worker automatically; verify with Chrome DevTools → Application → Manifest / Service Workers.

### 6.4 Install flow per platform
| Platform | How the user installs | What the app can do |
|---|---|---|
| **Android Chrome** | `beforeinstallprompt` fires; show a custom "Install app" button that calls `event.prompt()`. Fallback: ⋮ → "Install app". | Full standalone WebAPK, own icon, splash screen |
| **iOS Safari** | No `beforeinstallprompt`. Show step-by-step: Share → **Add to Home Screen**. | Standalone web app from the Home Screen |
| **Desktop Chrome/Edge** | Install icon in the address bar, or ⋮ → "Install Goal Counter". | Standalone window, no browser chrome |

### 6.5 Sharing UX
- Add a **Share** button on the Home / Share screen:
  ```ts
  if (navigator.share) {
    await navigator.share({
      title: 'Goal Counter',
      text: 'Track our 5v5 scores',
      url: window.location.origin,
    });
  } else {
    await navigator.clipboard.writeText(window.location.origin);
  }
  ```
- On desktop, optionally render a **QR code** (e.g. a small client-side QR library) so a friend can scan it and open the app immediately.
- Do **not** expect "click this link to auto-install". Installation always requires the browser's own install flow; the app can only guide the user.

### 6.6 Data ownership and limitations
- The SQLite database lives in **OPFS on each device**, scoped to the origin. Sharing the URL does **not** merge or share game data between phones.
- This is the correct v1 behaviour for a personal/team score tracker: the person running the app keeps their own history.
- Consequences to communicate clearly:
  - Clearing browser site data deletes the local database — warn users, and request persistent storage with `navigator.storage.persist()`.
  - A shared live scoreboard across multiple phones would require a backend (see §10). That is intentionally out of scope for v1.

### 6.7 Development note
`navigator.wakeLock` and PWA installation both require a secure context. Testing on a phone via a plain LAN IP (`http://192.168.x.x`) will **not** enable wake lock or install prompts. Use one of:
- A temporary HTTPS tunnel (Cloudflare Tunnel, ngrok, etc.),
- A staging deployment on the hosting provider,
- `localhost` with port forwarding via Chrome DevTools.

---

## 7. File Structure

```
goal-counter/
├─ index.html
├─ package.json
├─ vite.config.ts
├─ tsconfig.json
├─ public/
│  ├─ manifest.webmanifest
│  └─ icons/                # 192, 512
└─ src/
   ├─ main.ts               # bootstrap + router
   ├─ db/
   │  ├─ init.ts            # sqlite-wasm + OPFS init, schema migration
   │  ├─ migrations.ts      # versioned schema
   │  ├─ players.ts         # CRUD for players
   │  ├─ games.ts           # create/end/list games
   │  └─ events.ts          # goal_events insert + score update in a transaction
   ├─ ui/
   │  ├─ router.ts          # tiny hash-based router
   │  ├─ home.ts
   │  ├─ players.ts
   │  ├─ setup.ts
   │  ├─ live.ts
   │  ├─ summary.ts
   │  ├─ history.ts
   │  ├─ share.ts           # Share / Install screen
   │  └─ install.ts         # beforeinstallprompt handler + platform guide
   ├─ wakeLock.ts           # acquire / release / visibilitychange logic
   ├─ state/
   │  └─ activeGame.ts      # in-memory cache of the running game
   ├─ styles.css
   └─ sw-register.ts
```

**Routing** is hash-based (`#/`, `#/players`, `#/setup`, `#/live/:id`, `#/summary/:id`, `#/history`, `#/share`) so it works with installs and PWA shortcuts.

---

## 8. Implementation Phases

### Phase 1 — Scaffold (½ day)
- Vite + TS project, PWA plugin, manifest, icons.
- Hash router, placeholder screens.
- Verify "Install app" works in Chrome desktop and Android Chrome.

### Phase 2 — SQLite layer (1 day)
- Wire `@sqlite.org/sqlite-wasm` with OPFS.
- Run schema migration on first launch.
- Expose typed helpers: `listPlayers`, `addPlayer`, `createGame`, `recordGoal`, `resetScore`, `endGame`, `listGames`, `getGame`.
- **Critical check:** reload page → data still there.

### Phase 3 — Players CRUD (½ day)
- Add / rename / delete players.
- Unique-name validation.

### Phase 4 — Game setup (½ day)
- Team selection UI, starter/sub distinction, validation.

### Phase 5 — Live game + Wake Lock (1–1½ days)
- Score display, `+`/`−` per team (disabled at 0), Reset, End.
- Confirm dialogs.
- Every mutation is a DB transaction (insert event + update running score).
- Wire `wakeLock.ts`: acquire on Start Game, release on End Game, re-acquire on `visibilitychange`, toggle UI, rejection handling.

### Phase 6 — History & Summary (½ day)
- List + detail views.
- Basic aggregate stats (games played, W/D/L per team if desired).

### Phase 7 — Share / Install + Deployment (½ day)
- Share screen: `navigator.share`, copy fallback, QR code.
- `beforeinstallprompt` capture and custom install button.
- iOS "Add to Home Screen" guide.
- Deploy to Cloudflare Pages / Netlify / GitHub Pages; test the public URL on a real Android phone and a real iPhone.

### Phase 8 — Polish & Test (½ day)
- Thumb-friendly styling, dark mode, keyboard shortcuts (`A+/A-`, `B+/B-`).
- Manual test matrix (see §9).
- Build and install as PWA on both platforms.

---

## 9. Manual Test Checklist

- [ ] Fresh install: DB created, schema applied.
- [ ] Add 12 players → reload → all still present.
- [ ] Create a game with 5 starters + 2 subs per team.
- [ ] Score Team A three times → Team A shows 3, events logged.
- [ ] Press `−` on Team A → score back to 2.
- [ ] Press `−` at 0 → blocked.
- [ ] Reset → 0–0, `reset` event visible in summary.
- [ ] End game → Summary shows final score; History lists it.
- [ ] Reload during live game → score restored.
- [ ] **Wake lock: start a game on Android Chrome → screen stays on for 5+ minutes.**
- [ ] **Wake lock: switch tabs and return → lock is re-acquired automatically.**
- [ ] **Wake lock: End Game → lock is released; screen can dim normally.**
- [ ] **Wake lock: toggle "Turn off" → lock releases; toggle back on → re-acquires.**
- [ ] **Wake lock: low-battery / power-saving mode → app still scores; warning shown.**
- [ ] **iOS 18.4+: wake lock works from the installed Home Screen app.**
- [ ] **Share URL → open on a second phone → app loads and is installable.**
- [ ] **Android: install prompt / "Install app" button produces a standalone app with the correct icon.**
- [ ] **iOS: Share → Add to Home Screen produces a standalone app.**
- [ ] **Public URL works over HTTPS (no mixed content); service worker registers.**
- [ ] **Offline (DevTools → Offline) after first load → app still opens and scoring works.**

---

## 10. Future Ideas (post-v1)

- Goal attribution to a player (tap `+` → pick scorer).
- Match timer and half-time.
- Assist tracking.
- Export history as CSV / JSON, and import to another device.
- Per-player season leaderboard.
- **Shared live scoreboard:** a tiny backend (e.g. Cloudflare Durable Objects / Supabase Realtime) so multiple phones see the same score. This is the only way to make the score itself "shared", as opposed to sharing the app URL.
- QR code on the live screen for spectators to open a read-only view (requires the backend above).
- Custom team names (instead of A/B).

---

## 11. Deliverable Summary

A single-page PWA installable from Chrome, fully offline, with a local SQLite database. The screen stays awake during a live game via the Screen Wake Lock API, and the app is deployed to HTTPS so its URL can be shared and installed on any modern phone. The MVP ships in ~4–5 focused days; the highest-risk items are the SQLite-WASM/OPFS wiring (Phase 2) and the cross-platform install/wake-lock testing on real Android and iOS devices (Phase 7–8).
