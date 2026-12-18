# Arcade — Active Product Roadmap

The numbers below identify the current release sequence. Completed releases and production evidence are recorded in the [handoff](HANDOFF.md).

## December 18 usability release

- **Implemented.** Memory (solo, 12/24/36 tiles, bests, progress, Learning Mode, offline and save support); Chess automatic draw outcomes and repetition recovery; shared active play statistics; global navigation drawer and sticky responsive header with shared icons/profile states; fixed-size passive sync indicator and shared game toolbar with left-aligned game titles.
- **Acceptance.** Check new Memory boards, replay and resume; draw outcomes; active-time persistence, inactive/background pause and authenticated counter merge; navigation focus and narrow-screen layout. Local verification is recorded in the handoff. Physical-device validation of Memory and synced play time remains open.
- **Future consideration.** Evaluate competitive two-player Memory after the existing two-player expansion; no private-state or table work is required for the solo release.

## 1. Hangman and Rock, Paper, Scissors — High

- **Status.** Complete. Solo and online one-on-one modes are live for both games. Broader invite reliability remains Phase 2. Also high priority before Phase 3 is signed-in solo continuity. The shared save layer covers 32 games. Close when two real devices exchange moves without refresh, recover on focus and reconnect, and resolve conflicting saves without silent loss. Verify turn-based play, a timed puzzle and paused Snake checkpoints.
- **Hangman.** Solo play uses computer-selected words. In online one-on-one play, one player sets the word and the other guesses. The server keeps the answer hidden from the guesser until the round ends.
- **Rock, Paper, Scissors.** Play against the computer or an online opponent. The server locks each submitted choice and reveals both only after both players lock in.
- **Completion gate.** Passed. Verified both solo modes, production guest invitations and recovery, signed-in API recovery, private state, and simultaneous Rock, Paper, Scissors submissions.

## 2. Match invitation reliability — High

- **Status.** Implemented specific feedback for expired, cancelled and claimed invitations. Earlier closed links without a retained digest can still give a generic error. Verify real links and reconnects in production. The intermittent report remains open.
- **Scope.** Reproduce Invite Unavailable across invite creation, pending and accepted matches, new and returning guests, signed-in players, reloads, and reconnects. Check expired or revoked links, seat conflicts, identity changes, and transient API failures. Record the underlying outcome without logging invite tokens or email addresses.
- **Completion gate.** Fix confirmed regressions. Valid invitations open or resume the correct match. Expired, revoked, already-used, and temporarily unavailable invites show distinct messages and appropriate next actions. Verify on mobile and desktop.

## 3. Browser push notifications — Medium

- **Status.** Implemented and deployed. Local tests cover routing and opt-out, and the browser denial check passed. Real-device opt-in passed after the Cloud Run runtime received Firebase Cloud Messaging permission. Production phone testing confirmed delivery, opening the correct match, and continued play. Multi-device routing and unsubscribe remain open.
- **Scope.** Add explicit opt-in, match deep links, mute preferences and device-level subscription management. Keep in-app notifications available across permission states.
- **Decisions.** Firebase Cloud Messaging with a dedicated service worker, generic notification text and per-browser opt-in. Keep in-app match updates as the fallback. Supported browser and installed-PWA delivery remain subject to acceptance.
- **Completion gate.** Verify delivery and deduplication, unsubscribe, multi-device routing and graceful handling of denied or revoked permissions in production.

## 4. In-game menu and layout polish — High

- **Scope.** Implemented a three-dot menu at the top right, on its own row below the navigation header and above the playing area, opposite the left-aligned game title and icon. Move match-related actions into it. Keep the trigger and its space stable while checking connectivity and multiplayer capability. Resolve action visibility while the menu is closed and show understandable states if checks are still running when it opens.
- **Layout flow.** Board/table → player hand/tiles → turn actions → narration/feedback → cumulative scores. Retain seat indicators and decision-critical state with their board, and setup controls before play. Applied across the catalog and supported multiplayer views; Go Fish now uses its hand as the single rank-selection surface.
- **Viewport and phase flow (implemented; physical-device acceptance open).** Height-responsive Sudoku, Snake and Sum Logic place controls beside play on wide screens; Ultimate Tic-Tac-Toe, Wordle, Memory (including 36 tiles) and Spades fit shorter screens. Compact Tonk and Gin Rummy tables/hands/actions, readable Uno hands and color-choice modal, plus narrow-screen Battleship fleet switch with both grids on wide screens. Spades aligns the hand for bidding and returns on confirm; Hearts passing, Euchre trump and Cribbage discard guide the decision only when clipped and return to the board on local phase completion. Preserve scroll on ordinary turns. The handoff records the six-viewport audit and follow-up regression evidence.
- **Result and action flow.** Completed-board review follows board → outcome → primary continuation (replay, next round/hand or rematch) → detailed summary and cumulative record. Shared primary styling and focus/scroll reveal; active decisions and invitations stay near play, replacement/resignation controls stay in the game menu. Live counters remain beside play.
- **Open decisions.** Review direct access after testing the menu, match cards, score styling and last-move cues on phones, tablets and desktops. Review the exceptions recorded in the handoff (timed-game counters, interactive Yahtzee scorecard, integrated cards/controls, and phase-specific layouts).
- **Completion gate.** Verify keyboard navigation, focus return, touch targets, and stable layout through online, offline, and checking states. Review alignment and spacing across phones, portrait/landscape tablets and desktops. At default zoom, aim for the active board and essential controls above the fold at 360×640, 390×844, 768×1024, 1024×768, 1366×768 and 1440×900, including conditional controls, larger boards/hands and multiplayer. Where impossible, retain legibility/touch targets and provide an intentional alternative to repeated page scrolling. Keep iterating on polish during later releases.

## 5. Invitation and sign-in flows — High

- **Scope.** Implemented Arcade modals for match invitations and sign-in, including the email-link flow. Keep sign-in optional for multiplayer. Support direct invite links and email-link returns from another tab or device, with clear pending, success, and error states.
- **Completion gate.** Verify invite acceptance as a guest and while signed in, normal and cross-device email-link completion, return to the intended match or screen, and accessible focus and dismissal. Preserve recovery paths for invalid or expired links.

## 6. Learning mode and guided play — High

- **Status.** First release implemented across all 32 games. Normal play remains unchanged by default. Each solo game has its own opt-in, persistent Learning Mode, contextual explanations, a three-step guided tutorial, a distinct practice question and strategy advice. Backgammon, Spades and Cribbage use rule-engine-checked scenario answers. Tic-Tac-Toe and the three pilot games include position illustrations. Signed-in preferences reuse the existing profile sync.
- **Scope.** Keep hints advisory, never execute moves or inspect hidden opponent hands, unrevealed cards or puzzle solutions. Disable live guidance in human multiplayer. Keep How to Play lessons and practice isolated from live saves and statistics. Expand contextual suggestions, board-based interactive lessons, multiple scenarios and progressive difficulty where tester evidence warrants them.
- **Dependencies.** Shared game menu, existing profile preferences, rules engines, modal focus and accessibility. No new backend or account requirement.
- **Completion gate.** Verify default-off behavior, per-game toggling and mid-game continuity, legal and useful suggestions, offline use, signed-in settings sync, multiplayer isolation, and tutorial/practice independence on actual devices. Validate at least Backgammon, Spades and Cribbage with novice testers before considering deeper coverage complete. Full-board sandbox sessions and richer multi-step guided lessons remain open.

## 7. Expand two-player multiplayer — Medium

- **Status.** Reversi is live. Production guest play passed on mobile-sized browsers, and a full API match verified forced pass, scoring and rematch. Signed-in recovery across browsers remains open.
- **Scope.** Reuse server authority, invites, match lists, lifecycle, reconnect and notifications. For this phase, limit all variants to two players. Consider Mancala, Ultimate Tic-Tac-Toe, Checkers, Chess and Chinese Checkers next. Backgammon, Farkle and Yahtzee need server-owned randomness and turn sequencing.
- **Completion gate.** Verify signed-in Reversi recovery across browsers. Then choose the next game and apply the same production acceptance checks.

## 8. Private game state and multiplayer tables — Medium

- **Status.** Planned after Phase 1 verifies private state in two-player games.
- **Scope.** Start with Uno for variable seats and private hands, then Spades for partnerships. Decide table seating, disconnect behavior and bots. Consider two-human-plus-bots after full-human play works. Battleship, Dominoes, Go Fish, Hearts, Euchre, Gin Rummy, Tonk, Cribbage and Blackjack can reuse the resulting capabilities.
- **Completion gate.** Validate server-owned hidden state, seat-specific views, concurrent actions and the first full live table workflow before expanding.

## 9. Searchable game tags — Low

- **Status.** Implemented curated tags and category filters across 31 games. Local search tests passed. Check discoverability with testers.
- **Scope.** Add curated catalog tags such as trick-taking, word, strategy and two-player. Include tags in the existing search. Consider visible tag filters if usage justifies them.
- **Completion gate.** Verify tag searches find relevant games and partial and fuzzy title searches still work, including games without tags.

## 10. Asynchronous challenges — Low

- **Status.** Considered.
- **Scope.** Shared puzzles for Sudoku, Sum Logic and Wordle, shared deals for Solitaire, Spider Solitaire and FreeCell, and same-seed Snake challenges. Decide hints, attempts, scoring and retention.
- **Completion gate.** Prove the first versioned challenge reproduces across devices, supports independent resume and shows only intended results.

## 11. Public multiplayer and optional enhancements — Low

- **Status.** Considered as demand supports them.
- **Scope.** Public matchmaking, rankings, chat, email notifications and real-time Snake. Also consider a versioned shared screensaver and occasional decorative lobby pixel art.
- **Completion gate.** Review abuse controls, moderation, fairness and cost before public features. Preserve reduced-motion behavior and legibility for lobby polish.

## Continuous work

- **Production monitoring.** Baseline request volume, error rates, latency and cost. Measure cold starts separately. Initial working targets are under one second at p95 for foreground opponent updates and under two seconds for reconnect on a healthy connection.
- **Maintenance.** Address regressions, accessibility, security, offline and reconnect behavior, save conflicts, Spades layout and rules, and the arcade-wide screensaver and turn reminders. Preserve optional accounts and browser-bound guest identities.
- **Lifecycle refinements.** Use real usage to revisit history disclosure, archive recovery, inactivity and retention, quotas, notification badges, and invitation or rematch semantics. Adopt explicit result and rematch metadata as new games require it.
