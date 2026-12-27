# Arcade — Active Product Roadmap

The current release target is Milestone 1 (v1.0.0). Completed releases and historical evidence are recorded in the [handoff](HANDOFF.md). Additional game modes and experiments are not prerequisites for v1.

## Word Tiles (AR-023 / #43)

- Candidate v0.24.0: original 11×11 connected-word game with solo and private two-player play, shared persistence, server-side rack privacy and scoring, notifications, invitations and rematches. See [#43](https://github.com/davidlwatsonjr/arcade/issues/43) for actual verification, release and owner acceptance status.
- Difficulty refinement: all discovered legal moves (within the existing bounded search) are ranked into equal-quality tiers and sampled with Gaussian centers of 17%, 50%, and 83% from weakest to strongest. Difficulty also weights familiar vocabulary, rack balance, exposed premium squares and endgame tile deductions. Easy can occasionally make an excellent play and Hard can miss one; no hidden opponent tiles or future draws are used. Keep three difficulty settings and preserve existing saves. Recalibrate from owner play feedback; reproduce engine calibration with `node scripts/simulate-word-tiles.mjs 12 581`. See #43 for verification and acceptance.


## Milestone 1 — v1.0.0 production readiness

**Goal:** A stable, inviting, polished and accessible arcade with dependable solo play, guest and signed-in multiplayer, recovery, offline operation and safe updates. Release 1.0.0 only after the gates below pass; document bounded known limitations and defer nonblocking enhancements. Security, accessibility, reliability and performance remain continuous work.

### 1. Release/versioning and agent process — Critical

- **Status.** Implementation complete; CI and production rollout verified on December 18 for Arcade, SpeakEasy and NextHarbor. Owner verified live update notice on December 18 in two open windows, including screensaver and Game Over layering, explicit refresh, and preserved Game Over state. Offline launch after update and deferral remain open. First versioned release 0.15.0; footer displays running version and commit build identifier. Network-only version manifest, update notice with Update now/Later, explicit coherent-cache refresh, release test in CI. AGENTS.md describes version policy, tests and handoff.
- **Gate.** Three-app builds, CI and deployed manifest/footer match (passed). Owner confirmed notice and explicit update/resume (passed); defer and offline launch following the update on a physical device (pending). Every user-visible release receives a semantic bump; all builds have a distinct commit identity (docs-only releases may keep the semantic version).

### 2. Sidebar navigation — High

- **Lobby discovery and polish:** [AR-002 / #18](https://github.com/davidlwatsonjr/arcade/issues/18) tracks New & Improved, single-row curated sections in grid view, All Games controls, inline search clear and shared focus/appearance refinements. Owner device acceptance remains open.

- **Status.** Implemented in 0.16.0. Icon-led Pinned Games, In Progress, All Games and Multiplayer Matches disclosures start collapsed whenever the drawer opens; Lobby and utility actions remain direct. All game groups use the lobby catalog, account-scoped saves, pins, filters and ordering. All Games includes shared search, category-filter clearing and a link to the lobby library. Matches use the shared account-scoped directory and group actual matches by your turn, waiting and finished, with opponent and unread status. Direct links open the corresponding game or match; switching between solo and a different match on the same route reinitializes the game. The drawer scrolls independently.
- **Gate.** Local browser checks passed for keyboard disclosures, accessible controls, 44px touch targets, responsive layouts, shared filters, scroll lock, guest and signed-in save changes, offline play and direct match navigation/removal. Owner verified the deployed sidebar appearance and behavior. Broader physical phone/tablet, keyboard and scroll acceptance remain open. No API or save-schema changes. Lobby polish in 0.17.2 uses consistent collapsible Pinned, In Progress and Multiplayer matches sections, opens populated personal groups by default, keeps the full library open, and removes the redundant game count. In 0.18.0 empty personal sections are hidden, populated sections default open, and disclosure choices were synced with lobby layout and sort. In 0.18.2 disclosures are browser-local, account-scoped presentation preferences so a delayed profile update or another browser cannot reopen a section after the user closes it. Layout and sort still sync. Play a friend beside All Games opens an icon-led game picker with guest or signed-in creation and automatic invitation dialog. In 0.18.3 the picker uses the shared dropdown chevron, aligned icon-led choices and a centered primary Create match action. Match creation/join, sharing and other clear next-step actions use the same primary styling. In 0.18.4 the growing multiplayer selector scrolls independently in a viewport-constrained dialog with top/bottom clearance. Actual-device acceptance remains open.
- **0.19.0 unified progress.** Active and pending multiplayer matches share In Progress with solo saves in the lobby and drawer. Each match has its own card/route, game-level pin, multiplayer glyph, opponent/status/unread details and pending share. In 0.20.0 In Progress precedes Pinned; all multiplayer matches precede solo saves, grouped by your turn, invitation pending, then waiting for opponent (newest first within each group). Finished/cancelled matches are excluded from In Progress; My matches in the drawer opens all-game management and history with active/finished groupings, removal and unread updates. The existing per-game My matches remains available and preserves the open match while browsing or dismissing the list. The legacy lobby hash opens My matches. Offline cached cards remain visible but network actions are disabled. Owner acceptance remains open; consider history filters/search or a dedicated screen only if history grows enough to warrant it.

- **Catalog sorting and terminology (0.21.0).** Canonical product terms are in [GLOSSARY.md](../GLOSSARY.md). All Games and Statistics distinguish Launches from Time Played and support ascending/descending sorting; the shared catalog order follows into the drawer. Legacy sort preferences and counters are retained; owner acceptance remains open.

### 3. Signed-in solo continuity and existing multiplayer recovery — Critical — NEXT ACCEPTANCE

- **Status.** Shared solo autosave and live sync implemented across 32 games; two-context simulated recovery/conflict tests passed. Hangman/Rock Paper Scissors guest and private-state acceptance passed, as did Reversi guest play and forced pass/rematch API tests. Signed-in Reversi recovery across browsers remains open.
- **Gate.** Two real signed-in devices exchange moves without reload, resume after visibility/reconnect, and resolve conflicting changes without silent data loss. Cover turn-based play, timed puzzle, paused Snake, and account/guest separation. Verify simultaneous matches, invitations/recovery and rematches across all five current online games. Confirm signed-in Reversi recovery. Verify existing lifecycle and action-required notifications.

### 4. Match invitation reliability — High

- **Status.** Implemented specific feedback for expired, cancelled and claimed invitations. Earlier closed links without a retained digest can still give a generic error. In 0.18.0 pending matches expose the original link and copy/native-share actions in-game and through lobby/drawer match rows. 0.18.1 adds encrypted, creator-only retrieval for signed-in matches on any browser, with the same 48-hour expiry. Guest links remain browser-local. Hash-only legacy invitations migrate from the original browser or can be explicitly replaced without replacing the match. Dedicated Secret Manager key configured and backend deployed; signed-in physical-device acceptance remains open. Verify real links and reconnects in production. The intermittent report remains open.
- **Expired invitation management (0.21.3 candidate).** Expired links display their status and direct Create new invitation / Remove invitation actions in the shared invitation panel and board. Renewal atomically rotates the original host's credential and starts a new 48-hour window on the same match; obsolete links remain invalid. Existing guest-seat renewal preserves play (subject to the existing 30-day eligibility limit). Removal confirms cancellation and clears the local list/link. Offline mutations are disabled. Track acceptance in [AR-004 / #20](https://github.com/davidlwatsonjr/arcade/issues/20) and [AR-019 / #35](https://github.com/davidlwatsonjr/arcade/issues/35).
- **Scope.** Reproduce Invite Unavailable across invite creation, pending and accepted matches, new and returning guests, signed-in players, reloads, and reconnects. Check expired or revoked links, seat conflicts, identity changes, and transient API failures. Record the underlying outcome without logging invite tokens or email addresses.
- **Completion gate.** Fix confirmed regressions. Valid invitations open or resume the correct match. Expired, revoked, already-used, and temporarily unavailable invites show distinct messages and appropriate next actions. Verify on mobile and desktop.

### 5. Invitation and sign-in flows — High

- **Scope.** Implemented Arcade modals for match invitations and sign-in, including the email-link flow. Keep sign-in optional for multiplayer. Support direct invite links and email-link returns from another tab or device, with clear pending, success, and error states.
- **Completion gate.** Verify invite acceptance as a guest and while signed in, normal and cross-device email-link completion, return to the intended match or screen, and accessible focus and dismissal. Preserve recovery paths for invalid or expired links.

**Privacy checkpoint:** Public [Privacy Policy](https://arcade.davidlwatsonjr.com/privacy/) added for sign-in, optional cloud saves, guest multiplayer, invitations and push. Verify public deployment; register URL in OAuth Branding. Account export/deletion UI and shared-match retention remain open.

### 6. Browser push notifications — Medium

- **Status.** Implemented and deployed. Local tests cover routing and opt-out, and the browser denial check passed. Real-device opt-in passed after the Cloud Run runtime received Firebase Cloud Messaging permission. Production phone testing confirmed delivery, opening the correct match, and continued play. In 0.18.4 the dedicated push worker uses a transparent monochrome arcade-cabinet badge in addition to the full-color notification icon and checks for worker updates for existing enabled browsers. Owner confirmed the Android badge on December 19. v0.19.0 wakes the screensaver on foreground return, installed touch-app focus and a matching notification-click message; preserve the match route and underlying modal without input. Android launcher/notification reentry, multi-device routing and unsubscribe remain open.
- **Scope.** Add explicit opt-in, match deep links, mute preferences and device-level subscription management. Keep in-app notifications available across permission states.
- **Decisions.** Firebase Cloud Messaging with a dedicated service worker, generic notification text and per-browser opt-in. Keep in-app match updates as the fallback. Supported browser and installed-PWA delivery remain subject to acceptance.
- **Completion gate.** Verify delivery and deduplication, unsubscribe, multi-device routing and graceful handling of denied or revoked permissions in production.

### 7. In-game menu and layout polish — High

- **Scope.** Implemented a three-dot menu at the top right, on its own row below the navigation header and above the playing area, opposite the left-aligned game title and icon. Move match-related actions into it. Keep the trigger and its space stable while checking connectivity and multiplayer capability. Resolve action visibility while the menu is closed and show understandable states if checks are still running when it opens.
- **Settings and availability.** In 0.17.0 every solo game has a Settings group in the three-dot menu; global Settings is application-wide. Multiplayer actions are grouped, local game actions are grouped, and Back to Lobby is removed from the game menu (header and sidebar remain). Current-save variants use nested choices with existing confirmation and conflict safeguards. In 0.17.1 the entire checkbox/radio row activates its control without dismissing the menu, section dividers align consistently above headings, submenu disclosures match the drawer, modern shared checkboxes and radios retain native accessibility, and card dragging is always enabled (legacy disable preferences ignored). Offline network actions remain visible and disabled; account/session/profile loading uses reserved slots and pending states. In 0.17.2 the header account slot is a blank disabled button during online session resolution, switches to a responsive Offline label/icon without resizing, and uses a corrected settings gear; Wordle uses one tile glyph across the lobby, game and navigation. In 0.17.3 applicable replay/next-round actions remain in the menu alongside the result/board shortcuts across all 32 games; all five multiplayer games retain rematch actions in their Multiplayer group, disabled offline. In 0.17.4 accessible text and control sizes are defaults rather than opt-in settings; Appearance labels are shortened. In 0.17.5 Wordle, Sudoku and Sum Logic show persistent date/variant-specific daily status in Game actions; the UTC rollover and reproducible daily generation are covered by regression tests. Verify physical-device and actual account recovery as part of items 3–6.
- **Computer pacing (0.18.0).** Global Gameplay pacing applies to all computer opponents; game-specific pacing overrides are no longer offered or honored.
- **Tonk round status (0.17.8).** Independent completed and untouched rounds do not appear in In Progress; New round remains available in the menu and preserves cumulative points.
- **Wordle answer variety (0.17.7).** Expanded from 83 to 1,577 curated answers; random games retain encountered answers in the save until pool exhaustion, and daily puzzles use a deterministic no-repeat cycle from December 20, 2026. Existing daily dates and saved boards remain compatible.
- **Layout flow.** Board/table → player hand/tiles → turn actions → narration/feedback → cumulative scores. Retain seat indicators and decision-critical state with their board, and setup controls before play. Applied across the catalog and supported multiplayer views; Go Fish now uses its hand as the single rank-selection surface.
- **Viewport and phase flow (implemented; physical-device acceptance open).** Height-responsive Sudoku, Snake and Sum Logic place controls beside play on wide screens; Ultimate Tic-Tac-Toe, Wordle, Memory (including 36 tiles) and Spades fit shorter screens. Compact Tonk and Gin Rummy tables/hands/actions, readable Uno hands and color-choice modal, plus narrow-screen Battleship fleet switch with both grids on wide screens. Spades aligns the hand for bidding and returns on confirm; Hearts passing, Euchre trump and Cribbage discard guide the decision only when clipped and return to the board on local phase completion. Preserve scroll on ordinary turns. The handoff records the six-viewport audit and follow-up regression evidence.
- **Result and action flow.** Completed-board review follows board → outcome → primary continuation (replay, next round/hand or rematch) → detailed summary and cumulative record. Shared primary styling and focus/scroll reveal; active decisions and invitations stay near play, replacement/resignation controls stay in the game menu. Live counters remain beside play.
- **Spider Solitaire refinement.** See [#40](https://github.com/davidlwatsonjr/arcade/issues/40) for current implementation, validation and owner acceptance; candidate 0.22.0 adds table polish, exact stuck feedback, hints, resignation and same-deal replay.
- **Open decisions.** Review direct access after testing the menu, match cards, score styling and last-move cues on phones, tablets and desktops. Review the exceptions recorded in the handoff (timed-game counters, interactive Yahtzee scorecard, integrated cards/controls, and phase-specific layouts).
- **Completion gate.** Verify keyboard navigation, focus return, touch targets, and stable layout through online, offline, and checking states. Review alignment and spacing across phones, portrait/landscape tablets and desktops. At default zoom, aim for the active board and essential controls above the fold at 360×640, 390×844, 768×1024, 1024×768, 1366×768 and 1440×900, including conditional controls, larger boards/hands and multiplayer. Where impossible, retain legibility/touch targets and provide an intentional alternative to repeated page scrolling. Keep iterating on polish during later releases.

### 8. Learning mode and guided play — High

- **Status.** First release implemented across all 32 games. Normal play remains unchanged by default. Each solo game has its own opt-in, persistent Learning Mode, contextual explanations, a three-step guided tutorial, a distinct practice question and strategy advice. Backgammon, Spades and Cribbage use rule-engine-checked scenario answers. Tic-Tac-Toe and the three pilot games include position illustrations. Signed-in preferences reuse the existing profile sync.
- **Scope.** Keep hints advisory, never execute moves or inspect hidden opponent hands, unrevealed cards or puzzle solutions. Disable live guidance in human multiplayer. Keep How to Play lessons and practice isolated from live saves and statistics. Expand contextual suggestions, board-based interactive lessons, multiple scenarios and progressive difficulty where tester evidence warrants them.
- **Dependencies.** Shared game menu, existing profile preferences, rules engines, modal focus and accessibility. No new backend or account requirement.
- **Completion gate.** Verify default-off behavior, per-game toggling and mid-game continuity, legal and useful suggestions, offline use, signed-in settings sync, multiplayer isolation, and tutorial/practice independence on actual devices. Validate at least Backgammon, Spades and Cribbage with novice testers before considering deeper coverage complete. Full-board sandbox sessions and richer multi-step guided lessons are post-v1 enhancements, not release blockers.

### 9. Searchable game tags — Low

- **Status.** Implemented curated tags and category filters across 32 games. Local search tests passed. Check discoverability with testers.
- **Scope.** Add curated catalog tags such as trick-taking, word, strategy and two-player. Include tags in the existing search. Consider visible tag filters if usage justifies them.
- **Completion gate.** Verify tag searches find relevant games and partial and fuzzy title searches still work, including games without tags.

### 10a. Acceptance automation — Critical v1 prerequisite

- Phase 1: 101-ID traceability manifest, generated evidence report, non-deploying PR checks and failure artifacts. Review coverage status separately from test outcomes.
- Phase 2: isolated Auth/Firestore emulator tests of the real HTTP API, save conflicts, five multiplayer lifecycles and guest-seat recovery. Browser-to-emulator same-account sync, offline divergence/keep-device recovery and account-isolation passed CI; broader offline/background and notification lifecycles remain open.
- Phase 3: extend existing catalog suites with natural gameplay and reload, plus Firefox/WebKit smoke coverage. Remaining requirements are tracked individually in [acceptance/requirements.json](../acceptance/requirements.json).
- Phase 4: read-only scheduled and post-deployment smoke checks; [production run 51338780143](https://github.com/davidlwatsonjr/arcade/actions/runs/51338780143) failed at the Cloud Run /healthz route (Google HTML 404 despite working API authorization). Repair: versioned /v1/health route with strict service identity and post-deploy verification against the discovered Cloud Run URL; [PR #5](https://github.com/davidlwatsonjr/arcade/pull/5) merged after all [acceptance CI](https://github.com/davidlwatsonjr/arcade/actions/runs/51341047772) passed. [API deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/51342595622) and [full production smoke](https://github.com/davidlwatsonjr/arcade/actions/runs/51342989003) passed on 0.20.1. Independent release builds and saved-board update verification passed CI; accessibility delta gate passed CI, production latency/usage telemetry and final physical-device acceptance still required.
- Visual regression pilot: reuse the existing acceptance CI and synthetic fixtures for shared controls, with geometry assertions and paired base/candidate screenshots and advisory pixel deltas. No production deployment or version change required; native device acceptance remains separate. See acceptance/README.md.
- PR #4 also includes a 0.20.1 narrow Spades layout patch and deterministic Memory regression fixture. PR #4 is merged; production frontend reports 0.20.1. Do not treat CI success as approval for v1.

### 10. Final v1 release acceptance — Critical

- Validate the December 18 usability release: Memory board sizes, replay/recovery, Chess draw outcomes, active-time persistence and authenticated merge, navigation, sync icon and responsive layout. Verify catalog-wide start/play/results, offline, settings and accessibility on actual phone, tablet and desktop.
- Review known errors and telemetry, production stability, authentication/account isolation, data preservation and recovery, API quotas and cost. Resolve critical/high regressions or explicitly accept bounded nonblocking limitations. Verify frontend and API deploy/smoke tests. Record evidence in handoff, set version 1.0.0, deploy, tag release and verify footer/manifest.

## Post-v1 backlog (priority order)

### Competitive game quality and retention (AR-024 / #55) — High (proposed)

- **Status.** Considering; post-v1 candidate initiative, pending owner prioritization. [#55](https://github.com/davidlwatsonjr/arcade/issues/55) is the authoritative tracker; no new v1 release gate or implementation approval.
- **Scope.** Evaluate Chess AI levels, side/promotion choice, move review and tactical practice; Sudoku logical hints, difficulty and daily retention; Uno rules completeness and AI; Wordle daily retention and sharing. Consider shared local pass-and-play, difficulty calibration and game-specific statistics; verify existing parity before specification.
- **Coordination.** The separate multiplayer effort remains under [#28](https://github.com/davidlwatsonjr/arcade/issues/28), [#29](https://github.com/davidlwatsonjr/arcade/issues/29), [#31](https://github.com/davidlwatsonjr/arcade/issues/31) and [#39](https://github.com/davidlwatsonjr/arcade/issues/39). Reuse #24/#32 for learning and #30 for asynchronous challenges. Do not duplicate their scope or alter their gates.
- **Next action.** Owner selects candidate slices after validation against current main; specify and track independently verifiable work before implementation. Preserve offline solo, saves, rules, accessibility and account isolation. Private research remains in the project folder.

### 1. Expand two-player multiplayer — Medium

- **Status.** Reversi is live. Production guest play passed on mobile-sized browsers, and a full API match verified forced pass, scoring and rematch. Signed-in recovery across browsers remains open.
- **Scope.** Reuse server authority, invites, match lists, lifecycle, reconnect and notifications. For this phase, limit all variants to two players. Consider Mancala, Ultimate Tic-Tac-Toe, Checkers, Chess and Chinese Checkers next. Backgammon, Farkle and Yahtzee need server-owned randomness and turn sequencing.
- **Completion gate.** After Milestone 1 verifies signed-in Reversi recovery, choose the next game and apply the same production acceptance checks.

### 2. Private game state and multiplayer tables — Medium

- **Status.** Planned after Milestone 1 and existing two-player private-state validation.
- **Scope.** Start with Uno for variable seats and private hands, then Spades for partnerships. Decide table seating, disconnect behavior and bots. Consider two-human-plus-bots after full-human play works. Battleship, Dominoes, Go Fish, Hearts, Euchre, Gin Rummy, Tonk, Cribbage and Blackjack can reuse the resulting capabilities.
- **Completion gate.** Validate server-owned hidden state, seat-specific views, concurrent actions and the first full live table workflow before expanding.

### 3. Asynchronous challenges — Low

- **Status.** Considered.
- **Scope.** Shared puzzles for Sudoku, Sum Logic and Wordle, shared deals for Solitaire, Spider Solitaire and FreeCell, and same-seed Snake challenges. Decide hints, attempts, scoring and retention.
- **Completion gate.** Prove the first versioned challenge reproduces across devices, supports independent resume and shows only intended results.

### 4. Public multiplayer and optional enhancements — Low

- **Status.** Considered as demand supports them.
- **Scope.** Public matchmaking, rankings, chat, email notifications and real-time Snake. Also consider a versioned shared screensaver and occasional decorative lobby pixel art.
- **Completion gate.** Review abuse controls, moderation, fairness and cost before public features. Preserve reduced-motion behavior and legibility for lobby polish.

### 5. Optional learning and discovery enhancements — Low

Expand interactive board-based lessons, sandbox scenarios and progressive difficulty based on novice feedback. Consider visible tag filters after discovery testing. Competitive two-player Memory is a candidate for the two-player expansion.

## Continuous work

- **Production monitoring.** Baseline request volume, error rates, latency and cost. Measure cold starts separately. Initial working targets are under one second at p95 for foreground opponent updates and under two seconds for reconnect on a healthy connection.
- **Maintenance.** Address regressions, accessibility, security, offline and reconnect behavior, save conflicts, Spades layout and rules, and the arcade-wide screensaver and turn reminders. Preserve optional accounts and browser-bound guest identities.
- **Guest seat recovery (0.20.0).** The host of an active private two-player match can explicitly re-invite the guest into the same seat, immediately revoking the old browser identity, pausing play and preserving board, turn and private state. The encrypted, host-recoverable 48-hour single-use link can be rotated; it grants the seat, not proof of original identity. Signed-in opponents and ambiguous legacy hosts cannot be replaced. Owner acceptance G18 remains open. Future work: host-controlled re-invitation of a specific seat at multiplayer tables (including privacy, consent and fairness), optional guest-owned recovery or authenticated migration, and separately reviewed host-controlled signed-in player replacement or account-loss scenarios. No replacement in ranked play without a reviewed policy.
- **Lifecycle refinements.** Use real usage to revisit history disclosure, archive recovery, inactivity and retention, quotas, notification badges, and invitation or rematch semantics. Adopt explicit result and rematch metadata as new games require it.
