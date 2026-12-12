# Arcade — Project Handoff and Current Status

Updated December 12, 2026. Start with the [unified roadmap](https://github.com/davidlwatsonjr/arcade/blob/main/docs/ROADMAP.md) for priorities.

## What’s in place

- Arcade has 29 solo games, individual static game routes, offline PWA support after an initial online load, responsive grid/list lobby, pinned games and solo In Progress. Supported games autosave locally.
- Optional Firebase Google sign-in enables cloud saves plus synced pins, preferences, play counts and eligible scores. Profile handles save status and conflicts. Guest solo saves stay on the device unless imported. See [configuration and development](https://github.com/davidlwatsonjr/arcade#optional-cloud-saves).
- Tic-Tac-Toe and Connect Four have Play a friend and My matches on each game page. Signed-in players use their account, guests use a browser identity and nickname, and the invite opens the corresponding game. The server handles match rules and move revisions. The client refreshes the opened match and loads a game-specific match list on demand. Several online matches can coexist with a solo game. See [multiplayer UI](https://github.com/davidlwatsonjr/arcade/blob/main/src/multiplayer/Pilot.tsx).
- Multiplayer matches in the lobby lists both titles under Your turn, Waiting and Finished. Open a row to resume on its game page. The list refreshes only while open and visible.
- The optional lobby screensaver activates after three minutes of inactivity. Keyboard or pointer activity dismisses it, and the first dismissing tap is consumed. Mobile browser chrome matches the app background. See [screensaver source](https://github.com/davidlwatsonjr/arcade/blob/main/src/lobby/LobbyScreensaver.tsx).

## Production evidence and the next session

The [frontend release](https://github.com/davidlwatsonjr/arcade/actions/runs/48940122578) passed. On December 12 the production API returned HTTP 200 and an empty match list for a fresh guest identity using the Arcade origin. The earlier HTTP 404 is resolved for this endpoint. Two-browser creation, joining, play, reload and rematch passed locally for both games on December 6. Production guest API checks passed for both games, covering create, join, moves through a win, seat recovery, rematch and resign. The lobby list and cross-game resume passed a local two-browser test. The new Pages deployment passed, and the lobby button and empty guest state passed a live mobile viewport check. Both games also passed live two-browser guest checks for invites, moves, reloads, rematches and resigning. Signed-in recovery and physical-phone reconnect checks remain open.

Open the live [Tic-Tac-Toe page](https://arcade.davidlwatsonjr.com/games/tic-tac-toe/) and [Connect Four page](https://arcade.davidlwatsonjr.com/games/connect-four/) on two devices or isolated browser profiles. Create private matches, verify each side sees the correct board and turn, then reload and rematch. Record release, browser/device, identity type, results and any failure. Keep solo saves and multiplayer test data independent.

## Planned authentication work

Email magic links are planned as an optional Firebase sign-in method alongside Google. Validate account linking and cross-device recovery before release. The roadmap contains the implementation and acceptance details. See the [authentication roadmap](ROADMAP.md#next--add-email-magic-link-sign-in).

## Repositories and operations

- [Arcade frontend](https://github.com/davidlwatsonjr/arcade) uses React, TypeScript and Vite. Game rules and UI live in src/games, lobby in src/lobby, sync in src/cloud and multiplayer in src/multiplayer. Build with npm install, npm test, npm run build and npm run verify:offline. For Playwright checks, install Chromium with npx playwright install chromium and run npm run test:a11y.
- GitHub Pages deploys frontend main. Confirm the exact workflow run and test a fresh online load when verifying a release served by the PWA. Use [frontend deployment history](https://github.com/davidlwatsonjr/arcade/actions/workflows/deploy.yml).
- The private [Arcade API repository](https://github.com/davidlwatsonjr/arcade-api) uses Cloud Run in us-east1, Firebase token verification and Firestore. API checks run with npm run check. Production release is manual from main. The workflow sets PILOT_ENABLED=true for the current /v1/pilot routes. Use [API deployment workflow](https://github.com/davidlwatsonjr/arcade-api/actions/workflows/deploy.yml).
- Match updates use Firestore transactions. The open match reads through conditional HTTPS requests with a bounded server-side listener. Guest identity lives in browser local storage, so clearing that storage can remove access to guest matches. Production latency and cost measurements and invitation lifecycle policies remain roadmap work.

## Keep the project resumable

Update the roadmap and handoff when work changes status. Keep durable technical details beside the code and use Projects/Arcade in Google Drive for the planning and handoff copies. Retain earlier multiplayer architecture documents for decision history. Record completed, locally verified, and production-verified work with enough evidence for a new session to pick up from the current state.
