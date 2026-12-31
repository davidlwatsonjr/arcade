# v1 acceptance automation

The 101 IDs in requirements.json correspond to the Google Docs owner checklist. Evidence is mapped to existing suites rather than copying their tests. A covered status is an audit assessment, not a test result; partial and gap entries remain open. Use the generated report as an index, not an automatic owner sign-off.

## Run locally (bash / GitHub Actions)

Install root and server dependencies and Playwright Chromium, then:

```sh
source acceptance/env.sh
npm test
npm --prefix server run check
npm run build
npm run verify:offline
bash acceptance/independent-release.sh
ARCADE_REPORT_DIR=acceptance-report npm run test:a11y
node scripts/acceptance-report.mjs
```

For real datastore and Auth testing (Java 21 required), from the root:

```sh
npm exec --yes --package=firebase-tools@14.27.0 -- firebase emulators:exec --only auth,firestore --project demo-arcade-acceptance --config acceptance/firebase.json "node --test acceptance/backend.integration.mjs && node acceptance/emulator-browser.mjs"
```

The test refuses non-loopback emulator configuration. Uses disposable Auth accounts and emulator-only storage, real API HTTP calls and datastore transactions. Push messages are recorded, never delivered. Do not configure GCP production credentials or production API URLs. Firefox/WebKit checks use ARCADE_BROWSER with the installed browser.

The PR workflow runs without deploying. The production smoke workflow is read-only, runs after deployment or daily, and checks version identity, pages, API health (GET /v1/health, HTTP 200 with status ok and service arcade-api) and unauthorized access (GET /v1/saves, HTTP 401). The API deploy also checks the actual Cloud Run service URL before completing. It does not measure multiplayer p95 or cloud costs. For a specific frontend build set EXPECTED_BUILD when running the smoke script manually.

## Remaining gates

- Confirm emulator and all browser jobs pass; report failed/skipped checks explicitly. Keep existing release verification and axe reports.
- `catalog-play.pw.ts` plays games through their real controls, reloads mid-game and finishes rounds. Rules stay in the engine tests; add a row there for a new game.
- `emulator-*.pw.ts` run only through `acceptance/emulator-browser.mjs`. They cover signed-in saves, matches, guest replacement, email sign-in and which account a push reaches, using a recording push service. Production latency and usage are not measured by either.
- Preserve manual native PWA/push/Google sign-in, hands-on usability/novice checks and owner approval until verified.
- No production deploy from the PR; 0.20.1 candidate includes a Spades layout patch.

Release verification uses independently built immutable asset trees and a naturally played Tic-Tac-Toe board through update/offline reload/deferral. This extends the original check instead of introducing duplicate release scenarios; browser execution remains pending CI.

PR accessibility regression gate compares actual candidate and base reports by game, rule and affected DOM target; existing findings are not labeled conformant. New targets fail review. The browser-to-emulator sync test forwards Auth SDK requests to loopback and uses genuine emulator email links, HTTP API and Firestore. Browser-to-emulator sync passed CI; the delta gate uses identical, seeded opening-card fixtures for both builds to avoid false differences from shuffled card identities. Existing findings remain subject to review.

## Shared visual evidence pilot

Run `ARCADE_VISUAL_DIR=visual-report npx playwright test browser-tests/visual-evidence.pw.ts` after the synthetic build above. Fixed phone/tablet/desktop viewports, a signed-out fixture, reduced motion, a long palette label and blocked non-preview network calls keep captures repeatable and private. Browser assertions gate touch target size, chevron centering/inset, label overlap, horizontal overflow and keyboard focus return. CI captures identical scenes on the PR and its base, uploads both PNG sets plus per-pixel difference images and counts in `acceptance-chromium`. Changed pixels are advisory: inspect intentional and unexpected visual differences in review; structural and existing accessibility checks remain mandatory. No golden images or production data in the repo. Add new shared scenes only when they cover a distinct visual risk. Use the visual helper with actual app controls, not a duplicate test UI.

## Post-v1 AR-022.1 — Display name
- HTTP contract: `server/test/display-name.test.js` (token/UID scoping, validated names, fallback, conflict and isolation).
- Real Auth/Firestore acceptance: `acceptance/backend.integration.mjs` (independent UID-owned record and concurrent revisioned writes); `browser-tests/emulator-sync.pw.ts` (cross-device Profile edits, stale revision, offline and sign-out).
- Request tests in `src/cloud/displayName.test.ts` cover browser compatibility, cancellation, timeout and one token refresh on 401. `server/test/profile-verification.test.js` checks that rejected tokens and Admin lookup failures both block profile access and return distinct statuses. The built-app fixture in `browser-tests/display-name.pw.ts` covers a failed read, retry without `AbortSignal.any`, suggestion prefill, narrow layout, focus, validation and stale edit recovery.
- Pending before rollout: real Google/email-link provider linking in both orders, revocation and reauthentication on disposable accounts; actual mobile/desktop owner acceptance. Existing v1 gates remain unchanged.

AR-022.2 (#60): HTTP Match name contract in `server/test/match-display-name.test.js`, real Auth/Firestore tests in `acceptance/backend.integration.mjs`, and signed-in create/join preview in `browser-tests/emulator-sync.pw.ts`. Preserve existing guest, invitation and rematch acceptance IDs.
AR-022.3–.6 (#61–#64):
- Relationship rules and storage: `server/test/friend-*.test.js` and `acceptance/friends.integration.mjs`.
- HTTP API against real Auth and Firestore emulators: `acceptance/friends-api.integration.mjs`. Test names carry the lettered acceptance criteria from the issues, including identical responses and the measured timing difference for eligible and unknown addresses, crash recovery, invitation races, every supported Game, notification payloads and data deletion.
- Built app with a mocked API (`browser-tests/friends.pw.ts`): WCAG audit and overflow at five sizes, 44px targets, keyboard and focus, first use, retry, offline, signed-out, account-switch and switched-off states. Set `ARCADE_FRIENDS_VISUAL_DIR` to save screenshots.
- Real browsers and accounts (`browser-tests/emulator-friends.pw.ts`): request, accept, invite, play, rematch and remove between three accounts, notification count, and account switching.
- Manual: owner checks with two real accounts and one real notification device passed on v1.1.0 (2026-12-31).
