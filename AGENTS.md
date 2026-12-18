# Arcade game UI

For every new or changed game, use Hangman as the visual quality reference. Preserve each game's identity and mechanics.

- Give the player an inviting first screen, a recognizable play area and a clear next action. Show progress through the game itself as well as text.
- Prefer visual and DOM order: board/table (with current-seat context), player hand or tiles, turn actions, narration/feedback, then cumulative score/record. Keep setup and decision-critical live counters near the board; a scorecard that accepts a move is an action, not a historical scoreboard. Keep hand visibility stable during trick resolution.
- Reuse shared score, status and action styles in src/style-games.css and src/style-play-first.css. Avoid browser-default controls. Reserve space for changing status and align controls across states.
- Check solo and supported multiplayer views. Keep hidden information private. Show waiting, outcome and replay states clearly.
- Verify keyboard focus, touch targets, reduced motion, larger controls and color-vision settings. Include text or symbols with color feedback.
- Review phone, portrait/landscape tablet and desktop screenshots at the start, during play and at completion. Test short heights (360×640 and 1024×768 or 1366×768) as well as tall screens. Keep the entire active board and required controls visible from the top whenever practical; avoid reducing legibility or touch targets. Check narrow screens for clipped labels and page overflow. Fix visual regressions before release.
- On deliberate phase changes, scroll only when it improves the next action. Respect the sticky header, reduced motion and open dialogs/menus; do not repeatedly reposition during ordinary moves, selection or sync. Prefer a stable compact layout over automatic scrolling between every turn.
- Run npm test, npm run build and npm run test:a11y. The catalog layout check covers new games automatically. Record any unverified states in the handoff.
- Schedule computer decisions with computerDelay and cancel stale timers. Show Thinking during those decisions. Keep human multiplayer turns, puzzle input, timers and real-time controls immediate.
- After a round ends, show the board and outcome feedback, then the primary replay/next hand/rematch action, then detailed summaries and cumulative records. Live counters may remain by the board. Keep active move/invitation controls near play and destructive actions in the menu. Use the shared primary continuation style; do not bury it below statistics.
- Use GameAction for results. Connect the existing continuation handler so replay preserves records and the next hand keeps the match score. Test the result, board review and restart on narrow screens.

## Project workflow

- Read docs/ROADMAP.md (Milestone 1 is the current priority) and docs/HANDOFF.md before work; README.md lists local development, features and deployment. Drive project folder Projects/Arcade mirrors these documents.
- React/Vite client in src/, per-game rules and tests in src/games/, cloud/profile and shared multiplayer in src/cloud/ and src/multiplayer/, authoritative API in server/. Keep guest multiplayer and offline solo sessions available without an account. One solo save per game, multiple multiplayer matches. Keep private state server-side. Do not modify unrelated projects' cloud resources.
- Frontend GitHub Pages: .github/workflows/deploy.yml; API Cloud Run: .github/workflows/deploy-api.yml. Dedicated Firebase project davidlwatsonjr-arcade. Production: https://arcade.davidlwatsonjr.com/. Use workflow Firebase public web settings for production-configured local tests; never expose service credentials.
- Run npm install, npm test, npm run build, npm run verify:offline, npm run test:release and npm run test:a11y (Chromium installed via npx playwright install --with-deps chromium). When server changes, run its tests as specified in server/README.md and verify Cloud Run independently. Run browser checks against the built app, not dev server.

## Release and deploy policy

- Use the root `package.json` version as the single source of truth; keep the lockfile root version aligned where present. Follow app-oriented semantic versioning: patch for fixes/polish, minor for new or meaningfully expanded capabilities, major for a deliberate stable baseline or major incompatible change. Version 1.0.0 means the agreed production-readiness gates pass, not that all future ideas are complete.
- Bump the version in the same atomic release change as user-facing code; do not bump for docs/test-only changes. CI stamps every frontend build with the full Git commit SHA, even when the semantic version is unchanged. Local builds use a local identifier. Never hardcode footer versions, create automated bump commits, or include secrets in release metadata.
- The footer displays the running version and short build SHA; `version.json` gives the deployed identity. The update check bypasses the HTTP and service-worker caches, runs on initial load, focus, visibility/online changes and every 60 seconds while visible, and displays a dismissible nonmodal update notice. Never force a refresh or delete user data. Explicit updates wait for an installed matching offline cache before reload; keep saves and account sessions intact. Do not confuse frontend release with API deployment.
- Before pushing, compare against current main, preserve concurrent changes, run relevant tests and build, and keep commits atomic. Direct main pushes are appropriate only when authorized. Verify GitHub Actions and the actual deployed footer/manifest; distinguish local, CI, production and physical-device evidence. Report pending checks honestly.
- Add coverage for changed behavior, test phone/tablet/desktop and keyboard access, maintain consistent icon/profile states and sticky navigation, and preserve offline-first and optional authentication. Ensure modal focus/scroll lock and prefer non-disruptive notices over automatic reloads.
- Update the existing roadmap/handoff (repo and associated Drive project documents) for material changes, including acceptance gaps and the precise restart point.
