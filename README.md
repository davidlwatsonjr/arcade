# Arcade

Mobile-first arcade built with React, TypeScript, and Vite. Play solo or invite a friend to Tic-Tac-Toe or Connect Four.

See the [product roadmap](docs/ROADMAP.md) for priorities and the [project handoff](docs/HANDOFF.md) for current status, verification, and deployment details.

## Branding

The canonical screensaver and favicon artwork is `public/icon.svg`. The build rasterizes it to a 512×512 `/og-image.png` for Open Graph previews on the lobby and game routes. The launcher icons and notification badge are independent assets.

## Privacy

Read the public [Privacy Policy](https://arcade.davidlwatsonjr.com/privacy/) from the footer or sign-in/profile dialog. It covers optional account sync, guest multiplayer, invitations, notifications and request-based data access/deletion. The policy is available offline after the app precache installs. Account export/deletion UI and multiplayer retention policy remain open.

## Navigation

Open the drawer to expand In Progress, Pinned or All Games; My matches opens multiplayer history. Select a game or match directly; All Games shares the lobby search and filters.

Use the game’s three-dot menu for grouped Multiplayer, Settings and Game actions. Game-specific preferences and variants live here; the header Settings dialog is for Arcade-wide preferences. Network-only actions stay visible but disabled while offline.

## Learning mode

Memory supports 12/24/36-tile boards, saved progress and personal bests. Open the navigation drawer or Profile → View statistics to see Time Played and Launches by game. Time Played excludes background, modal, results, waiting and idle periods; signed-in accounts sync statistics.

All 33 games have optional solo guidance (off by default), accessible from the game menu’s Settings group or How to Play. How to Play includes guided lessons, independent practice scenarios and strategy tips. The per-game preference syncs through the existing account profile. Practice does not change game saves or scores; live hints are disabled in human matches.

## Games

- **Tic-Tac-Toe** — choose Easy, Medium, or Hard AI, or play a private match. Board, difficulty, and scores are kept in localStorage.
- **Spades** — four-player partnership game: you (South) and your computer partner (North) versus West and East. Bid Nil or 1–13, follow suit, break spades, score contracts and bags, and play to 500 points. In-progress matches automatically resume from localStorage. Blind Nil and jokers are intentionally excluded for now.

- **Connect Four** — seven-column board with a landing preview; Easy, Medium and Hard computer, private matches, score tracking.
- **Checkers** — mandatory captures, multi-jumps, kings, draws, private matches, and a computer opponent with Easy, Medium and Hard levels.
- **Dominoes** — four-player double-six block game, with a choice of end, draws for tied blocks and a game to 50, 100 (default), 150 or 200 points, or a private round for two.
- **Solitaire** — draw-one or draw-three Klondike, stock recycling, seven tableau columns, freely placed suited foundations, double-tap to foundation, elapsed time, scoring, undo, opt-in hints, manual auto-complete, and per-mode statistics.
- **Hearts** — four players, rotating pass direction, penalty points and shooting the moon.
- **Chess** — full move legality via `chess.js` (castling, en passant, checkmate, promotion), Easy, Medium and Hard computer players, a choice of side and promotion piece, undo and full move history, or a private match.

- **Blackjack** — player versus dealer, hit or stand, soft aces, standard 3:2 natural blackjack payout, persistent chips and statistics. First release excludes doubling, splitting and insurance.
- **Go Fish** — head-to-head against a computer, requests by rank, four-of-a-kind books and automatic draws. Every ask, gift, draw and refill is explained. Also as a private match.
- **Yahtzee** — five dice, hold and reroll, thirteen scoring categories, upper-section bonus, and private matches.

- **Tonk** — two-player five-card draw/discard game; rank sets, suited runs, laying off, knock at any deadwood total on your turn, undercuts, and double natural Tonk/going-out bonuses. The computer decides from its own hand and public cards only. Points add up, double bonuses included, until one side reaches 5, 10 (default) or 20 and wins the game. House rules vary; this is the initial Arcade variant.
- **Backgammon** — human vs. computer, standard starting setup and movement, hitting, bar re-entry, doubles, mandatory maximum dice usage, bearing off, undo until the turn ends, match wins, and private matches. No doubling cube or gammon scoring in the initial version.
- **Chinese Checkers** — two-player full 121-hole star board, adjacent moves and chained jumps over either color, race to fill the opposite triangle. A full triangle with at least one of your checkers wins, so stragglers cannot block it. The computer looks two of its own moves ahead.

- **Uno** — four-player color-and-number shedding game against three computer opponents with skips, direction reversals, draw twos and wilds, at Easy, Medium or Hard, as single rounds (default) or a game to 500 points, or a private match for two; no challenge or call-out penalties yet.
- **Reversi** — 8×8 flipping game with Easy, Medium and Hard computer, private matches, marked legal moves and flips, and an explained pass.
- **Mancala** — Kalah sowing, captures, and extra turns. Shows each seed land, marks the last move and explains the final count. Also as a private match.
- **Battleship** — place your own five-ship fleet or randomize it, then find and sink the concealed computer fleet, or a friend’s in a private match.
- **Farkle** — push-your-luck six-dice scoring and banking against the computer. Previews each selection and keeps a losing roll in view. Also as a private match.
- **Gin Rummy** — two-player sets/runs, deadwood evaluation, Gin, knocks, undercuts and layoffs. The hand can be shown with melds together or by rank. Play the computer, or a friend in a private match. The first to 100 points wins.
- **Euchre** — four-player partnerships, two-round trump bidding, right/left bowers and 10-point matches.
- **Cribbage** — two-player discard-to-crib, pegging, hand and crib scoring with every item listed, first to 121. Play the computer, or a friend in a private match.

- **Sudoku** — five difficulty tiers; unique-solution generation, notes, undo/redo, basic logical hints with explicitly labeled solution reveals, daily UTC puzzles, timer and local statistics. Difficulty uses clue count and singles/search heuristics, not a full advanced-technique classifier.

- **Sum Logic** — number-selection puzzles with five board sizes, unique-solution validation, extra region targets on Mensa and Ridiculous, tap/drag marking, undo/redo, hints, optional three-life mode, daily UTC puzzles and local saves. Difficulty is initially size-based.

- **Word Tiles** — original connected-word board game with 11×11 premium layout, seven-tile racks, blanks, score preview, exchange/pass, three solo AI difficulties and private online matches with server-authoritative scoring. Uses a bundled English word list (see public dictionary license).

- **Wordle** — five-letter guessing, six attempts, duplicate-aware letter feedback, keyboard Enter and a primary valid-guess submission button, expanded MIT-licensed dictionary of 14,855 five-letter guesses plus legacy words, 1,577 curated answers, random and daily games.
- **Spider Solitaire** — one, two and four suits, legal stack movement, stock dealing, eight completed runs, drag/tap and undo.
- **FreeCell Solitaire** — four free cells, eight columns, four foundations, capacity-limited supermoves, drag/tap and undo.

The Settings panel offers an optional color-vision-friendly palette; symbols, suit labels and other redundant cues remain available in the standard palette. This is an initial accessibility pass, not a formal WCAG audit.

## Architecture

Each new game is self-contained under `src/games/<game>/`, with its own `engine.ts` (pure rules and AI), React view, and rule tests. `src/main.tsx` wires game routes, the lobby, settings, and optional online features. Persistent state uses the shared `src/hooks/usePersistentState.ts` hook but separate localStorage keys for every game. Solo play requires no backend. Optional cloud saves and online matches use Arcade API.

Commits are grouped per game (`feat(connect-four)`, `feat(checkers)`, `feat(dominoes)`, `feat(solitaire)`, `feat(hearts)`, `feat(chess)`), followed by separate lobby integration commits. Additional fixes are committed independently.

The Cloud Run API lives in [server](server/README.md), with independent checks and deployment.

## Local development

Use Node.js 24 for frontend development and CI. The API has its own runtime (see server/README.md).

```sh
npm install
npm run dev
npm test
npm run build
npm run verify:offline
```

## Hosting

Deployed on GitHub Pages at https://arcade.davidlwatsonjr.com/ from pushes to `main` using GitHub Actions. Pushes that change only docs, browser tests, the API or non-deploy workflows skip the Pages deployment. In Settings → Pages, set the source to GitHub Actions and the custom domain to `arcade.davidlwatsonjr.com`. The DNS CNAME should target `davidlwatsonjr.github.io`.

## PWA and offline operation

Production builds run `scripts/build-pwa.mjs`, creating 192/512 PNG icons, an Apple touch icon, and a versioned service worker that **precaches the entire built site** (HTML, JavaScript, CSS, app icons, manifest, and local assets). Solo gameplay, computer opponents, and local saves work offline. Online multiplayer and cloud sync require connectivity. The app needs one successful online load to install and cache the version; complete the first online load before disconnecting. CI also runs `npm run verify:offline` to verify generated icons and every built resource is listed in the cache. Then switch to airplane mode and reload the installed app to test it.

After each deployment, open the app online once and wait for its new service worker to activate before relying on the updated offline version. Browser data clearing, private browsing, device storage pressure, or service-worker restrictions can remove the cache and saved localStorage. Offline storage is device-specific. Signed-in score sync resumes with connectivity. The service worker is generated at `dist/sw.js`; the source in `public/sw.js` is overwritten during the production build.

## Deep links and search indexing

Every game has a real static route at `/games/<slug>/` with an individual title, canonical URL, description, crawlable rules and related links. `src/game-catalog.json` is the shared catalog. The build generates the HTML pages, sitemap.xml and robots.txt before the offline precache. Direct URLs and reloads work on GitHub Pages and offline after installation. Submit https://arcade.davidlwatsonjr.com/sitemap.xml to Google Search Console and Bing Webmaster Tools.

Unknown paths use the branded static `public/404.html` with an HTTP 404 status, a home link and no search indexing. Release tests exercise nested missing URLs without JavaScript and check keyboard access and accessibility.

Card games support always-enabled pointer-based drag and drop as well as tap/click and keyboard controls. Drag legal cards to the target areas shown in each game; the rules engine still validates each move.


The lobby remembers grid/list layout and game ordering across signed-in devices. Sort All Games by Name, Category, Launches or Time Played in either direction; the drawer uses the same ordering. Statistics uses the same metric labels and sorting. Launches counts game openings, not refreshes; see the [Arcade glossary](GLOSSARY.md) for canonical product terms. Personal-section disclosures remain local to each browser and account, independent of background cloud sync. Pinned and In Progress appear only when populated; All Games always remains available. In Progress includes solo saves and separate active/pending multiplayer match cards, with multiplayer matches first (your turn, invitation pending, waiting for opponent), then solo saves, opponent/status/unread details and game-level pins. In Progress precedes Pinned in the lobby and drawer. My matches in the sidebar opens all-game match management, finished history and unread updates; the existing game-specific match list remains available from the three-dot menu and does not leave the selected match when opened or dismissed. Online match actions remain disabled offline while solo progress stays playable. Play a friend beside All Games opens a compact icon-led multiplayer game picker with a scrollable, viewport-constrained selector and primary Create match action, remembers the last game created, and lets guests start a match using a nickname. Pending invitations offer a read-only link, copy and native share when supported, both in the game and from lobby/sidebar progress cards and My matches. Signed-in match creators can retrieve the original pending invitation from any browser; guests retain browser-local links. The server encrypts recoverable tokens and exposes them only through a creator-authenticated, no-store endpoint while pending and unexpired. Older hash-only invitations migrate when the original browser supplies the matching token, or can be explicitly replaced without creating a new match. Hosts of active private two-player matches can re-invite a guest through the game menu. Confirmation immediately revokes the old guest identity and pauses play. The 48-hour, single-use link opens the exact reserved seat and preserves the board and turn; share it only with the intended guest. The host can recover or rotate the link, including from another browser when signed in. Signed-in opponent seats cannot be replaced; older matches with unidentifiable hosts are ineligible. Computer pacing is a global Gameplay preference for all computer opponents. Pinned and in-progress games also remain in All Games. The Wordle answer pool is kept separate from its larger accepted-guess dictionary to preserve daily puzzle consistency. Dictionary attribution is in `src/games/wordle/DICTIONARY-LICENSE.txt`. Random Wordle avoids repeats in the saved answer history until the 1,577-answer pool is exhausted (and avoids an immediate repeat at the cycle boundary). Daily Wordle retains the legacy schedule through December 19, 2026 and uses a deterministic shuffled cycle of all 1,577 answers from December 20; Sudoku and Sum Logic generate unique-solution puzzles from versioned UTC date and difficulty seeds. All three work offline, roll over at 00:00 UTC, and show the latest daily status in the game menu, even after switching to a random puzzle. Signed-in status merges across devices.

- **Ultimate Tic-Tac-Toe** — nine-board strategy against an offline AI with Easy, Medium and Hard, or a private match. Marks the playable boards, the board each move leads to, the last move and the winning line.
- **Snake** — offline reflex game with mobile swipe/on-screen and keyboard controls, adjustable speed, pause and local best score. No multiplayer.

Returning from the background, reopening the installed touch app or activating a matching push notification wakes the screensaver without replaying the input or closing the underlying game/modal.

The Settings panel includes general accessibility and appearance controls plus game-specific preferences. Automated axe and keyboard checks remain in CI without a public accessibility documentation page.

## Optional cloud saves

The Pages workflow uses the public Firebase web app configuration and Cloud Run URL from Arcade's dedicated `davidlwatsonjr-arcade` project. To enable cloud features in a local build, provide matching settings:

- `VITE_ARCADE_API_URL` from the Cloud Run service details
- `VITE_ARCADE_FIREBASE_API_KEY`, `VITE_ARCADE_FIREBASE_AUTH_DOMAIN`, `VITE_ARCADE_FIREBASE_PROJECT_ID`, and `VITE_ARCADE_FIREBASE_APP_ID` from the Arcade Firebase web app's `apiKey`, `authDomain`, `projectId`, and `appId`

Local builds derive the multiplayer endpoint from the API URL and can override it with `VITE_ARCADE_MATCH_API_URL`. The Sign In button appears in the lobby and games and becomes Profile after sign-in. Google sign-in must be enabled and the Arcade frontend hostname must be authorized in Firebase Authentication and in the API's CORS configuration. Supported games save locally as you play and automatically sync while signed in. Guest saves stay separate unless you choose to import them. If two devices change the same game, choose which save to keep. Players can continue to play locally without signing in. Pinned games, lobby view, sorting and last multiplayer game, accessibility and gameplay preferences, game settings, Launches, Time Played, and standalone score records also sync for signed-in players. Section disclosures stay local to each browser/account. Opt-in browser notifications use the Arcade launcher icon and a separate monochrome cabinet badge for supported Android status bars; the dedicated worker refreshes on opening the app. Arcade imports existing browser preferences and counters into the first account used on that browser. Each browser contributes its own counts, and the Snake high score uses the highest score.

## Release identity and updates

The footer shows the automatically calculated semantic app version (Git release tags are authoritative) and the running build identifier (short Git commit SHA in CI). The published `version.json` identifies the latest build; compare it with the footer to check for a stale tab. Foreground tabs check for updates every minute and on focus/reconnect. A nonmodal notice offers Update now or Later; updates never reload automatically. Existing offline data is retained. Run `npm run test:release` against a fresh production build to verify the real service-worker update flow. See [AGENTS.md](AGENTS.md) for release policy.

Release automation, user-facing notes and the curated public roadmap: see [release-notes/README.md](release-notes/README.md).
