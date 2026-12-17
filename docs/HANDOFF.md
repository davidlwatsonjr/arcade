# Arcade — Project Handoff and Current Status

Use the [active roadmap](ROADMAP.md) for the current execution order. Its numbering starts with remaining work. This handoff retains completed release and test evidence under the original phase numbers.

## Current restart point

Phase 1 is complete. Hangman and Rock, Paper, Scissors are live for solo and online guest or signed-in play. Next, validate invitations and solo continuity on real devices. The API distinguishes closed invitations by digest. Legacy closed links may still be generic. Test new links, reload, reconnect and email returns. The game menu now hosts match actions. Check focus, native sharing and narrow layouts. Signed-in active solo games check every four seconds and on resume. A two-context Chromium test with simulated auth and API covers Tic-Tac-Toe handoff and conflict resolution. Repeat on two signed-in devices, then check simultaneous offline edits, computer turns, puzzle clocks and paused Snake checkpoints. Revision checks protect writes. They do not reserve exclusive play on one device.

The Phase 1 release passed 194 frontend tests, 18 API tests, build, and offline verification. A mobile Chromium smoke test exercised both solo games. Production API checks covered invitation join, guest recovery, hidden word and choice state, simultaneous choices, round results, rematch, and separate signed-in Firebase session recovery. [Cloud Run deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/49562020780) · [Pages deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/49563482178)

Browser push is implemented and deployed. Use **Settings → Gameplay → Browser notifications** to opt in or out. Automatic Cloud Run deployment on a main push succeeded in [run 49078333992](https://github.com/davidlwatsonjr/arcade/actions/runs/49078333992), and the Pages release succeeded in [run 49078334065](https://github.com/davidlwatsonjr/arcade/actions/runs/49078334065). The 194 frontend tests, 16 API tests, production build, offline verification and local browser permission-denial check passed. Production phone testing confirmed delivery, opening the correct match, and continued play. Multi-device routing and unsubscribe remain open.

To complete Phase 3 acceptance, opt in with a supported browser on a real device, background Arcade, and have an opponent join or move. Check that the notification opens the correct match. Repeat with two opted-in devices for the same signed-in account, one opted-out device and revoked browser permission. Check that retries do not create extra notices and in-app updates remain visible. If registration cannot reach Firebase, confirm notification permission and service worker support. The live API accepted opt-out. After the owner granted the Cloud Run runtime Cloud Messaging send permission, real-device opt-in succeeded and a validate-only request correctly rejected an invalid registration. For registration failures, inspect the Cloud Run log entry Arcade push registration check failed, then check the Arcade project’s Cloud Messaging API and the Cloud Run runtime account’s `cloudmessaging.messages.create` permission.

A push rollout regression caused committed match writes to return HTTP 500. The Firestore update path now returns the match and revision-change flag expected by the API handler. The regression test covers new writes, retries and notification reads. [API hotfix](https://github.com/davidlwatsonjr/arcade/actions/runs/49079892307)

Push is best effort. Only committed opponent events trigger it, and the notification tag groups updates to the same match. A brief push deadline protects the move response. The in-app event remains the source of truth if delivery fails. Firestore stores registrations by token digest. Sign-out and opt-out remove the binding when online, and the backend ignores registrations older than 30 days. Token values must stay out of application logs.

## Protecting progress

Use GameAction for solo replacement commands in the three-dot menu. Pass inProgress for the shared confirmation or guard the handler when it also serves a mode selector. Keep routine play on the board and provide a result for replay and next-hand actions. Rock, Paper, Scissors has no persistent unfinished hand. Multiplayer retains its separate resignation and cancellation prompts. Settings remain in the header.

Solitaire supports free placement of aces, shared legal foundation moves for dragging and double-tapping, draw-one/draw-three mode switching, and elapsed active play time. Existing saves retain their occupied foundation positions and default to draw one; mode and position persist with the deal. A mode change after starting requires a new deal with confirmation. The timer starts on the first move and pauses while the page is hidden, a dialog/menu is open or the screensaver is active. For signed-in players, elapsed time is included with gameplay saves to avoid timer-only sync conflicts.

Regression coverage checks menu availability and Escape focus across the catalog, Solitaire cancel and confirm, Snake pause, and Spades restart. Manual device coverage of every game outcome and mode change remains incomplete.

## Recently shipped and verified

All Games fuzzy title search shipped in [Pages run 49074187625](https://github.com/davidlwatsonjr/arcade/actions/runs/49074187625). The mobile browser check covered offline filtering, the empty state and keyboard clearing.

The Phase 4 Reversi API deployed in [run 49075027261](https://github.com/davidlwatsonjr/arcade/actions/runs/49075027261). A full 60-move guest game against production verified invitation, reload, forced pass, scoring and rematch. Two mobile-sized browser sessions verified guest create, invite, join, move and reload. The frontend shipped in [Pages run 49075240062](https://github.com/davidlwatsonjr/arcade/actions/runs/49075240062). The owner set ARCADE_API_DEPLOY_ENABLED to true. Verify automatic API deployment on the next backend change and signed-in Reversi recovery in production.

Phase 1 production API acceptance passed on the dedicated project. Two independent Firebase sign-ins for a disposable account recovered the same UID, save and two matches. Reading one match's update in one session cleared that unread event in the other, preserved the Your turn state, and left the second match unread. The owner confirmed the real Google-to-email-link flow, recovery in a fresh browser, and the two-browser unread indicator check passed. Phase 1 is complete.

## Original Phase 1 evidence

- Production verified on December 12 in two isolated guest browsers and through the live API. Both Tic-Tac-Toe and Connect Four passed creation, invitation, join, moves through a win, reload and seat recovery, rematch, and resign. Guest lists returned HTTP 200 and each participant could list both game titles. The previous release was [48940122578](https://github.com/davidlwatsonjr/arcade/actions/runs/48940122578).
- Additional production verification used two 390px mobile-emulated Chromium contexts with both matches open at the same time. The guest went offline before an opponent move and regained an enabled board after reconnect in 431 ms in Tic-Tac-Toe and 299 ms in Connect Four. These are two observations. A keyboard Enter check opened the lobby list and found both titles. A later production smoke check reopened a saved solo Tic-Tac-Toe board while two live matches were active.
- The December 12 manual production run passed Google account recovery in a fresh browser for Tic-Tac-Toe and Connect Four. Both boards recovered on a physical Pixel 7a using Chrome on Wi-Fi in roughly 1.5 seconds each, within the two-second working target. The test also confirmed that a different guest cannot claim an already accepted invite.
- The manual run found that other devices stayed on the completed board when one player started a rematch. The fix advances live viewers to the active rematch. Completed history remains accessible and offers Open rematch. Production browser checks covered both games and a second tab for the same player. [Rematch deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/49020516054)
- Representative production latency, error-rate and cost measurements remain open. A production contention check passed for competing joins, invite reuse, participant visibility, equivalent retries, stale moves and pending invitation cancellation. A local rule check passed immediately before and after the 48-hour invite expiry. The elapsed-time boundary has no live measurement.

## Original Phase 2 implementation

- The lobby's Multiplayer matches control and the game's My matches control share MatchList. Your turn appears first, then Waiting, with a collapsible Finished section. Each sorts newest first and shows the title, opponent, result or turn, and local activity timestamp. A rematch opens as a separate active match while the prior result remains in Finished.
- Existing API data supports the change without schema migration or new endpoints. The presentation uses the two existing rules engines to distinguish a scored win from resignation and matches the API's deterministic successor ID to mark “Rematch started.” The Phase 2 regression covers this existing contract. Future expansion to other result or rematch models should supply explicit server metadata.
## Original Phase 3 release status

Phase 3 removal, resignation and invitation cancellation passed local browser testing. Ten API tests passed, including cancellation, per-player visibility, stale revisions and repeated requests. The frontend build and offline checks passed. Hiding is per player and preserves the opponent’s history and rematch markers. Hidden matches remain reachable by existing direct links for participants. Restore and retention policy remain open.

The automatic API rollout and the Pages deployment succeeded. Production smoke tests verified confirmation, resignation, retry, per-player visibility, and invitation cancellation. Phase 4 in-app notifications is live. Phase 5 email-link sign-in was verified in production. Linked-account cross-device recovery remains open. [Automatic API run](https://github.com/davidlwatsonjr/arcade-api/actions/runs/49021863121) · [Pages release](https://github.com/davidlwatsonjr/arcade/actions/runs/49022083678)

## Test evidence

- Local Phase 2 checks passed production build and offline verification, 189 frontend unit tests, all 20 browser tests and the targeted match-list axe scan. One earlier run timed out in the existing Chess AI test under concurrent load, then passed on rerun. The broader accessibility audit still reports its existing baseline findings. The API suite passed all seven tests. The [Phase 2 Pages deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/49016436806) passed build, CI and deploy. Live Chromium at mobile width verified the lobby and game lists, collapsible history, both resignation labels, rematch status and direct navigation. Phase 2 is complete.

## Original Phase 4 and 5 release evidence

Production API and browser checks covered opponent move and join events, read acknowledgement, and turn counts. The live API also passed resignations, rematch events and retry deduplication. Local Firestore transaction tests verified that read state persists without incrementing the board revision. Signed-in cross-device read state still needs a live two-device check.

The multiplayer lobby shows unread updates separately from matches that need a turn. Opening the relevant board acknowledges visible updates through the current event revision. Recipient visibility and read state are stored server-side. The lobby refreshes every eight seconds while expanded and every 20 seconds while collapsed for known players. Each match keeps its 16 most recent events. Guest browser identity stays local. Shared invitation URLs still travel outside Arcade and have no recipient account until accepted. Rematches notify the opponent when the new round starts.

The Firebase settings were confirmed and the production build now defaults VITE_ARCADE_EMAIL_LINK_ENABLED to true. A repository variable set to false disables the feature on the next Pages build. The live sign-in form and callback passed browser checks with mocked Firebase responses, including fresh-browser email entry and expired-link handling. Real email delivery and sign-in were confirmed in the dedicated project. Same-account linking and cross-device recovery of existing cloud saves and multiplayer matches passed the owner’s production checks. Browser push remains queued behind the account acceptance checks. [Email-link deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/49024173348)

For live acceptance, open Profile while signed in with Google and select Add email sign-in. Open the email link in that signed-in browser to link it to the existing account. Then open a fresh browser, choose Email me a sign-in link, complete sign-in and confirm the same saves and matches are present. Record the result without sharing the email link.

[API deployment](https://github.com/davidlwatsonjr/arcade-api/actions/runs/49022927206) · [Pages deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/49023309038)

## Game discovery backlog

All Games searches titles and tags instantly across 31 games. Check combined category and multiplayer filtering with testers. See the [roadmap](ROADMAP.md#8-searchable-game-tags--low) for scope and acceptance criteria.

## Existing product and operations

- Arcade has 29 solo games, static game routes, a grid/list lobby with pins and solo In Progress, and an offline PWA after the first online load. Supported games autosave. Optional Google Profile syncs eligible saves, preferences, pins, and play/score records. Local and account saves stay separate unless explicitly imported. [Arcade README](https://github.com/davidlwatsonjr/arcade#optional-cloud-saves)
- Guests use browser-local identity and one nickname. Signed-in players use the Firebase UID. Clearing browser storage can remove access to guest matches. Both titles use Play a friend and private invitation links. Match detail uses conditional HTTPS reads with a bounded server-side listener. Match mutations use Firestore transactions.
- The lobby and all games share a three-minute screensaver. Wake input is consumed. Reminders last 4.5 seconds and target 75–90 and 145–155 seconds after gameplay input, or 105–120 and 160–170 for slower games. Pointer motion and scrolling postpone prompts until quiet and reset the saver. Skip reminders during opponent turns, the first minute of a new multiplayer turn, dialogs, result review and Snake. Puzzle clocks and Snake pause under the screensaver. The screensaver setting controls both features. Mobile browser chrome matches the app background. [Screensaver source](https://github.com/davidlwatsonjr/arcade/blob/main/src/components/ArcadeScreensaver.tsx)
- Arcade frontend uses React, TypeScript and Vite. Code lives in src/games, src/lobby, src/cloud and src/multiplayer. Use npm install, npm test, npm run build, npm run verify:offline and npm run test:a11y with Chromium installed. The Pages build derives the multiplayer endpoint from the dedicated API URL. GitHub Pages deploys frontend main. Verify on a fresh online load because the PWA can cache an earlier release. [Frontend workflow](https://github.com/davidlwatsonjr/arcade/actions/workflows/deploy.yml)
- The API source lives in [server](../server/README.md). Independent API checks and Cloud Run deployments target davidlwatsonjr-arcade. The Pages workflow uses the dedicated Firebase project and Cloud Run service for production.

Keep roadmap and handoff in GitHub and Projects/Arcade aligned. Keep earlier architecture documents as decision history. Record locally verified, production verified and pending work separately.
