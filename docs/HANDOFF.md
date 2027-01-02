# Arcade — Project Handoff and Current Status

Use the [active roadmap](ROADMAP.md) for the current execution order. Milestone 1 (v1.0.0) is released. This handoff retains completed release and test evidence under the original phase numbers.

## December 18 release process and v1 milestone

Arcade 0.15.0 replaces the previously hardcoded v0.14 footer. SpeakEasy and NextHarbor use the same process (0.2.0 each). The root package version is the semantic source of truth and the build embeds the full Git SHA (short in the footer); local builds have a local identifier. The published version.json is network-only for release checks. Foreground tabs check every minute and on focus, visibility and reconnect. An accessible nonmodal Update available notice offers Update now or Later. No automatic reload. Explicit refresh waits for the matching coherent offline service worker; a failed preparation leaves the app running and offers retry. The initial upgrade from a pre-notice build requires a normal refresh after the new worker installs. No backend, save schema or auth changes.

Local production build, offline/32-route verification, all 238 unit tests, and the new live-update browser checks passed. The new checks exercise two successive releases, no unsolicited reload, explicit update, preserved local storage, offline relaunch and dismissal. Previous Pages run [50320770307](https://github.com/davidlwatsonjr/arcade/actions/runs/50320770307) passed 120 browser tests. December 18 production rollout verified: [Arcade Pages run 50325851284](https://github.com/davidlwatsonjr/arcade/actions/runs/50325851284) (0.15.0, 1817cdc), [SpeakEasy run 50325846387](https://github.com/davidlwatsonjr/speakeasy/actions/runs/50325846387) (0.2.0, 01bf192), and [NextHarbor run 50325837973](https://github.com/davidlwatsonjr/nextharbor/actions/runs/50325837973) (0.2.0, 9c899ac) all passed build, release browser regression, accessibility checks and deployment. Each live footer and version.json matched the respective full commit. Physical-device notice/deferral/update/resume/offline acceptance remains open for the next deployed change; document evidence separately from CI and browser verification.

## December 18 — sidebar navigation (0.16.0)

The drawer now opens with collapsed, independently expandable Pinned Games, In Progress, All Games and Multiplayer Matches sections. Each lists actual games or matches with icons and direct links; Lobby and utility actions remain separate. All Games includes inline search using the lobby's query and filters, a category-filter clear action, and Browse game library. Pins and active solo saves share an account-scoped catalog with the lobby; guest saves, other-tab changes and recovered saves update the list. Matches share the lobby's account-scoped directory, grouped by your turn, waiting and finished, with opponent and unread status. Removed matches disappear from both lists. Offline/unavailable multiplayer is hidden; solo navigation remains available. The drawer scrolls independently and uses 44px touch targets. Switching between solo and a different match on the same game route explicitly reinitializes the route to avoid retaining the prior match's state; no unsolicited reload or save-schema/API change.

Local checks passed: 238 unit tests, all 124 browser regression/accessibility checks (including sidebar, saved progress, account isolation, live sync, search, match navigation and sticky header), production-configured build, offline/32-route verification and release/update regression. Existing recorded WCAG findings remain; no claim of full conformance. Reviewed drawer screenshots at 360, 768 and 1366px. CI/Pages and physical-device acceptance are separate gates.

Pages deployment [50366387334](https://github.com/davidlwatsonjr/arcade/actions/runs/50366387334) for merged commit 3196286 succeeded. Owner acceptance: the v0.16.0 update notice appeared promptly in two live windows (screensaver active/inactive) with Game Over open; correct z-order, explicit refresh in under one second, and restored Game Over. Sidebar appearance and behavior accepted. Defer/offline launch after update and broader physical device coverage remain open.

Next: Milestone 1 item 3, signed-in solo continuity and existing multiplayer recovery. Repeat cross-device moves and recovery on two real signed-in devices, timed puzzles, paused Snake, conflict safety, account/guest isolation, and signed-in Reversi recovery; verify simultaneous matches and rematches across all five online games. Keep the release-update physical-device test and real sidebar usability check open. Item 4 invitation reliability follows. Additional game modes and multiplayer tables are post-v1.

## December 18 — grouped game settings and availability (0.17.0)

All 32 solo games share the Settings group (Learning Mode, game-specific toggles, inline choice disclosures with current values); Sudoku/Sum Logic difficulty, Memory size, Spider suit count, and Solitaire draw mode are active-save variants with the original reset confirmation and conflict guard. Daily puzzle/word commands join local Game actions, while live tools remain on the board. Multiplayer actions have a separate group; remove the redundant Back to Lobby link from the three-dot menu. Global Settings retains app-wide Appearance and Gameplay. Sign-in, multiplayer and account operations that require connectivity retain disabled controls; cached match lists remain visible but noninteractive offline. Session and first profile-data checks display pending states, with reserved header and save slots, and account-specific controls disabled until usable. Offline local play and preferences remain available; controls irrelevant to the current game/mode are omitted.

Local validation: all 238 unit and 128 browser regressions passed (118 general and 10 auth-enabled); production-configured build, offline/32-route and update-release verification passed. Reviewed complex menus at phone, tablet and desktop sizes. Existing WCAG baseline findings remain; physical-device and production acceptance are separate.

Pages deployment [50446514874](https://github.com/davidlwatsonjr/arcade/actions/runs/50446514874) for bc10c6a succeeded; live footer and Tic-Tac-Toe menu verified. Owner reported label/padding clicks dismissing menus and inconsistent group separators.

## December 19 — menu interaction polish (0.17.1)

Native checkbox and radio label clicks now activate the whole row without closing the menu; focus that briefly lands on the enclosing game region no longer dismisses it. Actual outside clicks, focus leaving to another control, Escape and action selection still dismiss as appropriate. Full-width section dividers sit above headings (not through the Settings legend). Game disclosures reuse the drawer’s right-side rotating chevron, expanded background/border and nested guide. A shared rounded purple checkbox and radio style applies to game menus, global Settings and How to Play, retaining native keyboard interaction and forced-colors rendering. Removed global and per-game drag preferences and their runtime gates; legacy values are ignored, leaving legal drag, click/tap and keyboard routes available. Current-save reset confirmations remain intact.

Local checks: 238 unit tests, 9 focused menu tests (including forced colors), 13 sidebar and card-dragging regressions, production build, offline/32-route and update-release verification passed. Reviewed menu screenshots at 360, 768 and 1366px. Full browser suite is the CI deployment gate; production and real-device acceptance are separate.

## December 19 — lobby and header polish (0.17.2)

Account header reserves an actual disabled blank button until online sign-in state resolves; offline shows a disconnected icon on compact screens and icon plus Offline on wide screens. Known signed-in users retain access to cached Profile information offline; online-only account actions remain disabled. Corrected the shared Settings gear. The lobby removes the redundant game count and uses a more compact introduction. Pinned, In Progress and Multiplayer matches use the shared disclosure treatment; empty personal groups start collapsed and populated groups open by default, with explicit toggles respected. All Games stays open. Multiplayer retains its shared directory, turn/unread indicators and match lifecycle, without a new page or API. Wordle now uses one compact tile glyph across cards, headers, navigation and statistics.

Next: continue the Milestone 1 manual acceptance plan, especially physical-device header/lobby/keyboard checks and signed-in cross-device solo/multiplayer recovery. No backend or save-schema changes.

## December 18 usability release

Memory is the 32nd game. Solo play provides shuffled 12-, 24- or 36-tile boards, attempts, progress, elapsed time and per-size bests (fewest attempts, fastest time, wins). A mismatch conceals after 850 ms; matched tiles stay visible. Changing size or restarting an active board requires confirmation. The shared result dialog, Learning Mode, catalog/search, in-progress detection, offline assets and account-scoped solo save support are included. As with other timed games, timer-only changes stay local until a gameplay checkpoint to avoid save conflicts. Competitive multiplayer is a future consideration.

Chess now reconstructs the chess.js position from saved SAN history before each turn so threefold repetition survives reload and cloud recovery. Checkmate, stalemate, insufficient material, threefold repetition and the fifty-move rule resolve to clear result text. Arcade uses automatic casual-game draws rather than requiring a formal claim; legacy terminal positions are recorded once. A legacy history that cannot reproduce the saved FEN falls back to the FEN, so earlier repetition cannot be reconstructed in that case.

The shared active-time tracker starts after interaction on a game surface and pauses for hidden or unfocused tabs, open dialogs or game menus, screensaver, results, paused Snake, multiplayer waiting and save conflicts. After 90 seconds of no board input it stops counting. It checkpoints every 15 seconds, on pause and on navigation. Local browser tabs share an interaction lease; authenticated devices merge monotonic counters without duplicating retries. Separate actively played sessions on distinct devices add together, even if their wall-clock times overlap. Play time starts with this release; there is no historic backfill. Guests keep local data, and signed-in statistics use existing profile sync. Statistics is available from the navigation drawer and Profile, with active time and launches by game.

The global hamburger opens a scroll-locked, keyboard-accessible drawer with lobby sections, multiplayer matches when online, Statistics, How to Play, Settings and account access. Existing header actions remain available. How to Play, Settings and Sign In/Profile now share the drawer icons. All three show icon and label above 1000px and icon-only below, with 44px targets and stable account loading width. Signed-out uses the outlined profile; signed-in without a usable photo uses the filled silhouette with checkmark (matching SpeakEasy); signed-in with a photo uses that photo in both header and drawer. Labels and titles remain accessible. The header stays sticky on the lobby and game routes; its opaque background covers scrolling content, and dynamically measured header height offsets library/deep links. The viewport-fixed drawer remains above the header and restores exact scroll position on closure or transition to another dialog; the regression suite checks both 360px and 1280px. The solo sync indicator is a passive icon in a fixed 48px slot, animated only while checking or saving (unless reduced motion is requested). It is not a button or tab stop. Accessible status text remains, and the Profile action signals save attention and opens the existing conflict recovery controls. All 32 games now render their single page heading and game icon on the left of the shared game toolbar, opposite the sync status and three-dot menu. Long names wrap on narrow screens; the sticky global header contains only the brand and navigation actions. Browser coverage verifies title alignment at 320px, 360px and 1280px, including signed-in sync status.

Local release verification: 238 unit tests, 53 existing browser tests and 3 additional browser tests (Memory completion/reload/replay, sidebar/statistics, active time and pause), production build and offline verification passed. Phone and desktop screenshots reviewed at start, during play, on completion, and in navigation and statistics. Production deployment and physical-device acceptance are tracked separately.

## Game flow and layout consistency

The UI guideline is board/table → player hand or tiles → turn actions → narration/feedback → cumulative score. Spades now shows the hand before Place your bid, preserves the hand during trick resolution, and keeps feedback and score below. The hand stays readable when bidding; bid targets are at least 44px. Hearts, Euchre, Cribbage, Tonk, Gin Rummy, Uno, Go Fish and Dominoes keep their hands ahead of turn actions and feedback. Seat context remains next to the table; cumulative score moves below narration. Chess, Checkers, Chinese Checkers, Connect Four, Tic-Tac-Toe, Ultimate Tic-Tac-Toe, Mancala, Reversi, Backgammon and Battleship place records after the board and feedback; immediate dice actions precede feedback. Hangman/Wordle place the letter input before feedback; Rock, Paper, Scissors puts the duel ahead of choices and records. Multiplayer uses the shared title, opponent names above the board, choices/participation actions and feedback below. No engine, save schema or API changes.

Intentional exceptions for review:
- **Snake, Memory, Sudoku, Sum Logic and Solitaire:** live score, elapsed time, progress, errors/lives and puzzle setup are valuable beside or above the play surface. Historical bests/details belong below or in Statistics.
- **Yahtzee:** the category scorecard is the move selector, directly after dice and Roll; the total is a separate footer. **Farkle:** unbanked points are live risk information; player totals are separate below feedback.
- **Blackjack:** dealer and human hands are the table itself; current bankroll and bet remain near play, win/loss/push record below. **Go Fish:** the hand is the single rank-selection surface; duplicate Ask buttons removed. Each unique rank shows its count, the rank just received is marked, and each supports click/tap, keyboard and drag to the computer. Controls are disabled while the computer acts. Targeted browser regression verifies rank counts, keyboard, drag and single-action persistence.
- **Chinese Checkers:** both goals, the last move and the checkers home stay on or above the board; phones get a zoom button in place of tiny targets.
- **Cribbage:** one table holds the starter, crib and pegging count from the discard on, so the hand keeps its place; every scoring item is listed below the result. **Euchre:** upcard and trump selection remain adjacent after the hand; active trump/seat context stays near the table. **Uno:** current color and direction are live table context; **Gin Rummy:** individual discard/knock actions belong beside the corresponding card and deadwood stays in the hand heading.
- **Backgammon, Battleship, Solitaire variants and Hangman:** board components include their own live controls (bar/off and dice, two fleets, stock/foundations/tableau, or word/lives and keyboard). Preserve those groups. Difficulty, suit count and board size are setup rather than turn actions. Learning hints remain opt-in and above play when enabled; result overlays and menu actions stay shared.

Local validation targets all 32 routes, mobile and desktop, including bidding, trick resolution, gameplay, results, and existing accessibility/flow regression checks. Physical-device and exhaustive live match-state review remain open.

## December 18 — first-screen playability audit

Spades: automatic hand alignment on the human bidding turn (including new hands and opponent-first bidding), with the heading 8 CSS px below the sticky header; confirm returns to the top immediately, even if other seats are still bidding. Ordinary selections and moves do not reposition the page. Auto-scroll waits for dialogs, menus, the screensaver and hidden tabs; reduced-motion uses instant scrolling. The existing table remains the keyboard destination after a bid. No engine, save or server change.

Local Chromium audit: fresh solo play at 360×640 and 390×844 phones, 768×1024 portrait tablet, 1024×768 landscape tablet, 1366×768 laptop, and 1440×900 desktop (192 first screens). Also exercised Spades play/bid, Tonk draw→action, Gin Rummy draw→discard, Cribbage discard→pegging, Hearts pass→play, Uno wild choice, and Memory 36 on those sizes. Normal/default settings, CSS viewports, no browser chrome; external requests blocked. Representative screenshots reviewed. Measurements below are approximate element bottom positions from the top (compare with screen height); random deals and later hands may differ.

| Game | Confirmed first-screen issue | Recommendation at time of audit |
| --- | --- | --- |
| Sudoku | Number pad/tools reach y733 on 640px phone and y982 on 768/900px-height wide screens. | Height-aware square board, keypad beside it on wide screens, compact setup row. |
| Snake | Direction pad reaches y690 on 640px phone and y944 at 768/900px-height wide sizes; Start is below y768 on landscape/laptop. | Fit playfield to available height; place controls alongside where possible; keep pause accessible without scrolling. |
| Ultimate Tic-Tac-Toe | Board reaches y825 on landscape tablet/1366×768 laptop. | Fit 9×9 board to available height without compromising cell touch targets. |
| Tonk | Actions reach y688 before draw, y851 after draw on 640px phone; Knock y782 in 768px landscape/laptop. | Compact table and stable action strip, keep playable cards with draw/discard/meld/knock controls. |
| Gin Rummy | Hand ends y667 on 640px phone; after draw, discard/knock buttons y850, knock drop zone y938. | Compact opponent area and hand, unify discard/knock actions without obscuring card selection. |
| Uno | Hand/action y671/733 on 640px phone; wild chooser y859 (also 844px phone), y766 on 768px wide viewport; disabled draw action extends further. | Compact opponent stacks and hand; accessible focused wild-color chooser (possibly modal), keep draw/pass with hand. |
| Battleship | Enemy waters fully visible on phones (y479/509); own fleet extends y850/910. Both fit wide screens. | Compact fleet overview with Enemy/Your fleet toggle or responsive paired boards; retain easy damage review and targeting. |
| Memory | 36 tiles reach y664 on 640px phone and y877 on 768px landscape/laptop; default board fits. | Fit larger board to height or adapt columns, preserving usable tiles. |
| Wordle | Keyboard ends y654 on 640px phone. | Compact vertical spacing or use available height for keyboard while retaining readable letters. |
| Sum Logic | Turn mode/undo controls y801 on landscape tablet/laptop. | Height-bound puzzle or put mode actions adjacent on wide screens. |
| Spades | Auto-scroll makes bid confirmation visible on all six sizes (bottom y506–578). Playing cards fit at top (y521–756); hand panel ends y795 on 768px landscape/laptop, little headroom. | Assess compact table and responsive height for thinking/hints/large-text settings. |

No initial essential-control clipping observed in Hangman, Rock Paper Scissors, Dominoes, Chess, Checkers, Backgammon, Chinese Checkers, Hearts, Klondike Solitaire, Blackjack, Go Fish, Yahtzee, Tic-Tac-Toe, Connect Four, Reversi, Euchre, Cribbage, Mancala, Farkle, Spider Solitaire or FreeCell. Cribbage pegging and Hearts after pass also fit in sampled states. This is not a guarantee for every later board: test long tableau stacks, enlarged card hands, Memory sizes, expanded learning hints, accessibility settings, browser chrome, multiplayer states, and end-game continuations on actual devices.

Phase-specific candidates: Hearts pass (hand + three-card confirmation), Euchre trump (hand + upcard), and Cribbage discard (hand + crib) can use the same meaningful phase entry/exit concept if testing warrants it. Uno wild selection should keep the current card context, then return focus to the board. Avoid automatic scrolling for ordinary moves/rolls, Snake steering, or each draw/discard; compact layouts and stable controls are better. Yahtzee's interactive scorecard already fits at default sizes. Preserve player scroll position when reviewing results/reconnecting/syncing; use shared result overlays for next-hand actions and shared game menu for replacement actions.

Verification: 238 unit tests, production-configured build, offline/SEO verification, and 72 distinct browser checks passed across the full regression run and focused retests. The layout assertion was made atomic to avoid measuring different frames during bid scrolling. Existing WCAG baseline findings remain; physical devices and exhaustive game-state review are pending. Prior Go Fish release [50288190113](https://github.com/davidlwatsonjr/arcade/actions/runs/50288190113) succeeded. This audit preceded the follow-up implementation below. Spades scrolling release [50291301473](https://github.com/davidlwatsonjr/arcade/actions/runs/50291301473) succeeded.

## December 18 — responsive playability follow-up

All recommendations from the preceding audit are implemented. Sudoku, Snake and Sum Logic use a two-column play/control layout on wider screens and height-aware boards on compact screens. Snake's speed and live score share one row; starting, pausing and steering maintain board focus without scrolling. Ultimate Tic-Tac-Toe, 36-tile Memory and Wordle scale to available height. Spades compresses felt and hand padding on short wide screens, and non-interactive played cards remain individually visible on short viewports. Bidding behavior is unchanged.

Tonk uses a compact opponent/table display, piles you tap to draw, and grouped meld/discard/knock actions beside the hand; dragging remains supported. Gin Rummy now uses a selectable hand and shared Discard selected/Knock actions; click/tap or drag, only an eligible card can be discarded, and Knock requires at most ten remaining deadwood points. Uno uses compact opponent stacks and readable legal/nonlegal cards; a scroll-locked, keyboard-operable color picker confirms a Wild once, cancels without playing and restores focus without scrolling. Battleship uses an accessible Enemy waters/Your fleet switch with remaining ship counts on narrow screens; wider screens retain both grids. No opponent card faces or enemy ship positions are exposed. No game engine, save schema or API changes.

Hearts pass, Euchre trump selection and Cribbage discard use shared phase guidance: if the hand and decision area is clipped, bring it into view below the sticky header; keep the viewport stable on selection; return to the top once the locally confirmed phase completes. Respect reduced motion, screen saver, hidden tabs, settings and menus. Do not move the viewport for ordinary turns, mid-phase CPU updates or remote-only completion. Cribbage's pegging table and hand remain in normal play flow.

Re-audited all 32 fresh solo routes at 360×640, 390×844, 768×1024, 1024×768, 1366×768 and 1440×900 using Chromium with default settings; representative screenshots reviewed for phone, landscape tablet and desktop. Also sampled post-draw Tonk/Gin Rummy, both mobile Battleship views, Uno's Wild picker, Memory 36, Hearts play, Spades play and Cribbage pegging. All targeted first-screen board and turn-control fit checks pass at these six sizes. Examples (CSS bottom y): on 360×640, Tonk post-draw actions about 554 rather than 851, Gin Rummy about 533 rather than 938, Snake about 612 rather than 690, and Wordle about 598 rather than 654; wide landscape Spades hand panel about 681 rather than 795. Sudoku daily/new-puzzle and historical stats may still require scrolling by design, as do larger/late-game states or accessibility enlargement when necessary.

Verification: 238 unit tests, production-configured build, offline/32-route verification, 83 distinct browser checks (59 existing regressions, 3 all-game layout checks and 21 focused Spades/viewport/phase checks). Existing WCAG baseline findings remain; no claim of full conformance. Real phones/tablets, browser chrome, enlarged controls and fonts, unusually large cards/regions and exhaustive live multiplayer/reconnect states remain acceptance work. Keep Phase 4 open for real-world validation and further polish rather than claiming all layouts fit every possible state.

## December 18 — primary next-action polish

Audited all 32 solo games and all five online games. Completed-board flow is now board/hand → outcome → primary continuation → hand breakdown, history and cumulative statistics. GameAction retains the result dialog, then renders a consistent, minimum 44px primary button when reviewing the board. Review focus reveals that button if clipped. Spades/Cribbage hand details and Chess move history no longer precede the next action. Wordle, Sudoku and Sum Logic prioritize the primary new puzzle action over daily modes/preferences; Snake hides inactive directional controls after the round. Live counters and setup remain adjacent to play. Online rematch/open-rematch precedes Reversi's disc record, invitation sharing and Hangman word submission use primary styling; cancellation, resignation and replacement remain in the menu. No gameplay, persistence, scoring or API changes.

Verification: all 32 solo terminal snapshots verify board → outcome → continuation → record, no horizontal overflow and 44px touch targets at six phone/tablet/desktop sizes, then restart. Five mocked-API multiplayer cases verify Rematch and Share invitation plus the five existing match tests (42 focused checks passed). Tic-Tac-Toe completed board was visually reviewed at 360×640, 768×1024 and 1366×768. 238 unit tests, production-configured build and offline/32-route verification passed. The preceding responsive playability release successfully deployed in [50295148025](https://github.com/davidlwatsonjr/arcade/actions/runs/50295148025). Physical-device and live multiplayer acceptance remain open.

CI follow-up: [run 50318666408](https://github.com/davidlwatsonjr/arcade/actions/runs/50318666408) passed unit tests, build, offline verification and 119/120 browser tests. The Spades bid layout assertion sampled viewport-relative bounds in separate Playwright calls during automatic smooth scrolling, producing a false overlap. The corrected test samples all rectangles in a single browser evaluation and preserves the strict non-overlap assertion. The related scoreboard-order test uses the same approach. Twenty repeated runs of the failing test passed locally. No application or accessibility requirements were changed.

## Existing production validation evidence (historical phase numbering)

Phase 1 is complete. Hangman and Rock, Paper, Scissors are live for solo and online guest or signed-in play. Next, validate invitations and solo continuity on real devices. The API distinguishes closed invitations by digest. Legacy closed links may still be generic. Test new links, reload, reconnect and email returns. The game menu now hosts match actions. Check focus, native sharing and narrow layouts. Signed-in active solo games check every four seconds and on resume. A two-context Chromium test with simulated auth and API covers Tic-Tac-Toe handoff and conflict resolution. Repeat on two signed-in devices, then check simultaneous offline edits, computer turns, puzzle clocks and paused Snake checkpoints. Revision checks protect writes. They do not reserve exclusive play on one device.

The Phase 1 release passed 194 frontend tests, 18 API tests, build, and offline verification. A mobile Chromium smoke test exercised both solo games. Production API checks covered invitation join, guest recovery, hidden word and choice state, simultaneous choices, round results, rematch, and separate signed-in Firebase session recovery. [Cloud Run deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/49562020780) · [Pages deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/49563482178)

Browser push is implemented and deployed. Use **Settings → Gameplay → Browser notifications** to opt in or out. Automatic Cloud Run deployment on a main push succeeded in [run 49078333992](https://github.com/davidlwatsonjr/arcade/actions/runs/49078333992), and the Pages release succeeded in [run 49078334065](https://github.com/davidlwatsonjr/arcade/actions/runs/49078334065). The 194 frontend tests, 16 API tests, production build, offline verification and local browser permission-denial check passed. Production phone testing confirmed delivery, opening the correct match, and continued play. Multi-device routing and unsubscribe remain open.

To complete Phase 3 acceptance, opt in with a supported browser on a real device, background Arcade, and have an opponent join or move. Check that the notification opens the correct match. Repeat with two opted-in devices for the same signed-in account, one opted-out device and revoked browser permission. Check that retries do not create extra notices and in-app updates remain visible. If registration cannot reach Firebase, confirm notification permission and service worker support. The live API accepted opt-out. After the owner granted the Cloud Run runtime Cloud Messaging send permission, real-device opt-in succeeded and a validate-only request correctly rejected an invalid registration. For registration failures, inspect the Cloud Run log entry Arcade push registration check failed, then check the Arcade project’s Cloud Messaging API and the Cloud Run runtime account’s `cloudmessaging.messages.create` permission.

A push rollout regression caused committed match writes to return HTTP 500. The Firestore update path now returns the match and revision-change flag expected by the API handler. The regression test covers new writes, retries and notification reads. [API hotfix](https://github.com/davidlwatsonjr/arcade/actions/runs/49079892307)

Push is best effort. Only committed opponent events trigger it, and the notification tag groups updates to the same match. A brief push deadline protects the move response. The in-app event remains the source of truth if delivery fails. Firestore stores registrations by token digest. Sign-out and opt-out remove the binding when online, and the backend ignores registrations older than 30 days. Token values must stay out of application logs.

## Learning mode (Phase 6)

All 31 solo games now offer per-game Learning Mode, off by default. Enable it from the game menu, How to Play or Settings → Game Settings. Toggles use the existing account-scoped `arcade:game-overrides:v1` preference and do not restart play. No live advice appears in human multiplayer. Guidance is rendered only when enabled and uses visible state: tactical examples include legal captures, wins/blocks, Cribbage expected hand value using hypothetical starters, legal Spades leads and follow-suit, Backgammon bar and dice constraints, and Sudoku/Sum Logic logical deductions. Recommendations are teaching heuristics, not guaranteed optimal moves.

How to Play provides a guided three-step lesson, distinct practice scenario with feedback, and a strategy lesson for every catalog game. The three initial card/board pilots have engine-checked examples and visual scenarios, as does Tic-Tac-Toe (visual examples). Lessons operate entirely in component state and do not touch real games, scores or stats. These are short standalone exercises, not full-board sandbox games. Prioritize more guided positions, visual highlighting, deeper strategy and novice testing based on feedback.

Local verification: 226 frontend unit tests, 53 browser tests, production build, installable offline assets and all 31 canonical routes passed. Browser tests covered default-off and toggling every game at 360px and 1280px, mid-game persistence, separate practice, modal accessibility, and multiplayer isolation. The two simulated signed-in browser test also verified enabling and disabling the preference on one device and recovering it on focus in the other without replacing the board. An offline reload smoke test exposed a pre-existing host Vary: Origin cache-key mismatch for static assets. The service worker now matches the immutable same-origin precache without varying on request headers. The new regression test passed offline reload, retained learning preference and practice feedback. Reviewed mobile and desktop screenshots for the pilot games. Production deployment and physical-device acceptance still need confirmation.

Resume by checking Backgammon, Spades and Cribbage with a novice, checking the preference on two real signed-in devices and verifying offline use. Then expand richer tutorials or resume the roadmap's invitation/solo continuity and two-player multiplayer work. Existing WCAG baseline warnings remain tracked separately.

## Protecting progress

Use GameAction for solo replacement commands in the three-dot menu. Pass inProgress for the shared confirmation or guard the handler when it also serves a mode selector. Keep routine play on the board and provide a result for replay and next-hand actions. Rock, Paper, Scissors has no persistent unfinished hand. Multiplayer retains its separate resignation and cancellation prompts. Settings remain in the header.

Solitaire supports free placement of aces, shared legal foundation moves for dragging and double-tapping, draw-one/draw-three mode switching, and elapsed active play time. Existing saves retain their occupied foundation positions and default to draw one; mode and position persist with the deal. A mode change after starting requires a new deal with confirmation. The timer starts on the first move and pauses while the page is hidden, a dialog/menu is open or the screensaver is active. For signed-in players, elapsed time is included with gameplay saves to avoid timer-only sync conflicts. The three-dot menu offers Undo (up to the latest 180 moves, including stock draws and recycling) and Statistics. Auto-complete appears only when all tableau cards are exposed and a simulated sequence of foundation moves and stock draws legally finishes the deal; it requires an explicit activation. Hints default off and can be enabled in Game Settings. Scoring is classic-inspired with a zero floor; score and move count roll back on undo while time continues. Records count started deals and track wins, win rate, best winning time, fewest winning moves and best winning score per draw mode. Historical wins without mode information remain in the lifetime total; partial legacy deals do not set best-result records. Undo history and statistics are stored with the game save, and the hint preference uses profile sync.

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

## December 19 — persistent game actions (0.17.3)

All 32 solo result continuations remain in Game actions while their board shortcuts are visible. The shared handler retains active-save confirmation and conflict/pending guards without adding an abandonment prompt to completed rounds. All five multiplayer games keep Rematch / Open rematch in Multiplayer alongside the board continuation, with the same offline and busy guards. Invitation sharing remains available in both locations. Phase-specific actions are shown only when applicable. No API or save-schema changes.

Acceptance: check both action surfaces after View game on each game, restart or continue without losing cumulative records, and verify multiplayer rematch and invitation availability offline/online. Physical-device acceptance remains open for Milestone 1.

Local validation: 238 unit tests, 136 browser/accessibility tests (all 32 completed solo games, all five online games, Wordle cancellation/acceptance and rematch creation/opening), production-configured build, offline/32-route verification and release/update checks passed. The release browser check passed on retry after a transient local Chromium timeout. Existing accessibility baseline findings remain; production deployment and physical-device acceptance are separate gates.

## December 19 — default accessible sizing (0.17.4)

Removed Larger text and Larger controls from Appearance and made their typography and touch-target rules default, ignoring legacy saved values. System reduced-motion behavior remains honored. Simplified Appearance labels and removed redundant introductory text; the screensaver setting still controls the game reminders. Verify responsive text reflow, touch targets, compact settings and account/guest preference compatibility.

Local validation: 239 unit tests, 136 full-suite browser tests plus the new focused Appearance regression, production build, offline verification (32 routes), and release/update checks passed. Reviewed Settings at 320, 360 and 768px. Existing WCAG findings and actual-device acceptance remain separate.

## December 19 — daily puzzle status (0.17.5)

Wordle, Sudoku and Sum Logic now display Not tried, Started, Attempted (exhausted attempts/lives) or Solved on their daily menu action. Status is UTC-date and variant specific; the latest date/status per variant persists separately from the active puzzle, with monotonic account-profile merging so a stale device cannot undo completion. Older saved daily boards can populate the indicator when opened; no historical completion can be inferred after an earlier board was replaced. Wordle selects from the bundled 83-answer pool; Sudoku and Sum Logic deterministically generate unique-solution puzzles from date, level and versioned seeds. No external daily feed or midnight server task is required. Wordle answers can repeat over time. The daily menu rolls over at UTC midnight and on focus/visibility changes. No API change.

The v0.17.4 Pages run failed its Tonk continuation regression on a naturally settled new deal and did not deploy. Keying the Tonk result by round ensures consecutive instant results receive a fresh dialog; a deterministic regression reproduces the natural Tonk case. Version 0.17.5 includes the sizing patch.

Local validation: 243 unit tests, 143 browser/accessibility tests (including five daily status tests and the natural Tonk regression), production build, offline/32-route verification, and release/update checks passed. Reviewed daily menu at 320, 360 and 768px. Existing accessibility findings and real-device cross-account/daily acceptance remain open.

Final UI refinements: daily actions omit the UTC suffix (the reset remains UTC); sync uses a symmetric two-arrow refresh glyph, spins only during checking/saving and remains static for reduced motion, offline, settled or attention states.
After the final label/glyph changes, 49 affected browser tests passed (including active/idle/reduced-motion sync and menu accessibility), along with rebuild, offline verification and release/update checks. The complete 143-test run passed before those final refinements; CI reruns the full suite on the exact release commit.

## December 19 — Wordle primary submission (0.17.6)

Wordle retains its existing on-screen Enter key and adds a primary Submit guess button after keyboard feedback, in the same position as the reviewed New word continuation. Both use the existing guess handler; the primary button stays disabled until the input is a valid five-letter dictionary word and disappears on completion. No new game or save rules.

The board height reserves space for the additional primary action on short displays without moving or resizing the keyboard. Local validation: 243 unit tests; production build, offline/32-route verification and update-release check; 49 related result/daily/viewport checks plus both Wordle submission tests after correcting their sign-in readiness setup. Reviewed phone layout at 320 and 360px. The exact commit receives the full CI gate.

## December 19 — Wordle answer variety (0.17.7)

The accepted-guess dictionary was already over 14,000 words, but playable answers numbered only 83. Expanded the curated answer pool to 1,577 recognizable five-letter words, independent of the accepted-guess dictionary. Random puzzles retain encountered answers in their game save, including the current answer from an older save; they cycle only after exhausting the pool, avoiding an immediate boundary repeat. Historical random encounters before this update cannot be reconstructed. Daily schedules through December 19 stay unchanged; from December 20 UTC the expanded pool follows a fixed deterministic shuffled cycle. Preserve historical daily schedules when changing the pool in a future release. No API changes; the full history fits the existing 64 KiB save limit.

Local validation: 247 unit tests, eight focused Wordle/daily browser tests (including persistent repeat prevention), production build, offline/32-route and release/update checks passed (the latter on retry). Full CI and physical-device acceptance remain separate.

## December 19 — Tonk independent rounds (0.17.8)

Tonk has no target match score: each deal settles independently, with cumulative points (including double bonuses). The shared progress predicate excludes settled rounds and untouched new deals, including legacy saves; actual moves count even after stock/hand counts return to their initial values. The replay action is New round in the result, reviewed board and persistent game menu, preserving cumulative points and confirming replacement only for a played, unfinished round. Reset game and scores explicitly describes the existing full reset. No API change.

Local validation: 249 unit tests, three focused Tonk browser regressions (including completed and untouched rounds in the lobby/drawer and replay points), production build, offline/32-route and release/update checks passed. Full CI and physical-device acceptance remain separate.

Full local browser suite: 146 of 147 initially passed; existing catalog menu count expected one Tonk action. Updated it to expect the intentionally persistent New round and reset actions; the catalog test passed on rerun. No additional version bump for the test-only correction.

## December 19 — Lobby discovery and invitation sharing (0.18.0)

Computer pacing is now global only across all computer opponents; legacy per-game speed values no longer affect play and existing Learning Mode settings are retained. The lobby hides empty Pinned, In Progress and Multiplayer matches sections, defaults populated sections open, and remembers disclosure choices, view and order. Section preferences and the most recently created multiplayer game are account-scoped and sync when signed in. The compact Play a friend action beside All Games opens the same icon-led five-game picker for guests and signed-in players. Creating a match opens the correct game and invitation dialog, with no sign-in prerequisite. Pending invitations expose the original read-only link, copy and native share (where supported) on the game screen and in share dialogs accessible from the game menu, lobby and drawer. Only the creating browser retains the private token; another device can recover the match but cannot re-share the original secret from Arcade. The rest of the invite lifecycle is unchanged. No server or save-schema change.

Local verification: 251 unit tests, production build, offline/32-route and release checks passed. The full 148-test browser suite passed across the initial run (147 passed, one incorrect audit selector) and corrected rerun; all 42 focused checks on the final build passed, including scoped axe scans of the picker and invitation dialogs. Existing catalog accessibility baseline findings remain. Reviewed desktop and phone at 320–1366px. Device acceptance remains open: updated owner checklist G14–G16 covers the picker, guest and account creation, re-sharing, offline states, persisted disclosure settings and global pacing. Next: Milestone 1 item 3 real-device continuity and recovery, followed by invitation reliability.

## December 19 — Signed-in invitation recovery (0.18.1)

Pending invitation recovery is now creator-authenticated across browsers for signed-in accounts. The API stores AES-256-GCM ciphertext with match/creator-bound authenticated data and keeps the existing join digest; the dedicated no-store endpoint checks creator, pending state and 48-hour validity inside a transaction. Normal match responses and lists exclude ciphertext/digests; accepting or cancelling deletes recoverable ciphertext. Guests remain browser-local. Legacy hash-only links are preserved when presented from their creating browser; if lost, the creator can explicitly replace the link without changing the match ID or extending expiry. The old URL then becomes invalid.

Deployment: owner provisioned the dedicated Secret Manager key and secret-level runtime accessor. Initial Cloud Run startup attempts failed because the key contained an extra byte. Normalize surrounding whitespace, retain strict hex validation, and preserve the original key version. Backend fix 9ab2b23 deployed successfully in run 50496028185; revision arcade-api-00011-77g serves 100% of traffic. Production guest create/detail/list and cancellation, rejection of guest and invalid credentials at the recovery endpoint, and absence of secrets in ordinary match data verified. Frontend release follows the backend independently. No plaintext keys or tokens in the repository or logs. Owner should recheck G15 using two real authenticated browsers and verify the same link remains usable by a second player; confirm guests and expired/cancelled invitations cannot recover a link.

Local verification: all 23 API tests (including newline-key regression), 251 frontend unit tests and 149 browser tests passed, including simulated cross-browser signed-in sharing, legacy recovery and guest behavior. Production-configured build, offline/32-route and release/update checks passed. Existing WCAG baseline findings remain.

## December 19 — Persistent lobby disclosures (0.18.2)

Pinned, In Progress and Multiplayer matches now retain explicit disclosure choices in browser-local storage scoped to the signed-in account (or guest), rather than allowing background profile reconciliation to replace their open/closed state. Existing profile disclosure values seed the initial state; grid/list, sort, pins and other profile data still sync. Direct match links still temporarily expand the relevant section. No API change.

Owner acceptance: on a signed-in lobby with populated personal sections, close each one, wait for background saves or match refreshes, reload, reopen a section, and reload again. Repeat in a second browser to confirm independent presentation choices. Confirm layout and sort still sync. Resume Milestone 1 item 3 and G15 signed-in invitation recovery after acceptance.

Local validation: 251 unit and 150 browser tests passed, including signed-in delayed profile reconciliation, stale-tab profile writes, reloads, guest disclosure persistence and responsive checks. Production build, offline/32-route and release/update checks passed. Existing accessibility baseline findings remain. The same regression failed on v0.18.1 at the stale profile write. Main df46205, Pages run 50499847935 succeeded; live v0.18.2 manifest/footer and guest collapse/reload verified.

## December 19 — Picker and primary-action polish (0.18.3)

The Play a friend dialog is compact, with aligned full-width game selector, listbox and centered primary Create match action. Single-select options use leading game icons and a trailing selected check instead of checkbox-like boxes; shared SVG chevrons rotate appropriately. Keyboard list navigation and mobile internal scrolling are retained. Generic modal and multiplayer rules no longer override primary styling, fixing match create/join, invite copy and Hangman Set word. Email link Continue, invitation retry, required Farkle roll/keep, Dominoes pass and Blackjack refill use the primary style. Strategic alternatives and utility actions remain neutral; legacy invite replacement still requires confirmation. No API change.

Owner acceptance: G14–G16, check picker visual alignment, selection and primary buttons on phone/tablet/desktop, then Milestone 1 item 3 signed-in continuity.

Local validation: 251 unit and 152 browser tests passed, including narrow/wide picker alignment, keyboard selection, scoped axe, primary action styling and all 32 game viewport checks. Production build, offline/32-route and release/update checks passed. Visual review of open picker at 360px and 1280px confirmed fit and hierarchy; physical-device owner acceptance and existing WCAG baseline findings remain open.

## December 19 — Growing picker and Android notification badge (0.18.4)

Play a friend retains viewport-relative top/bottom clearance as the supported catalog grows. The list shrinks and scrolls independently, keeps nickname/Create match reachable, and permits body scrolling on exceptionally short screens. New 96px transparent monochrome cabinet badge is generated and precached alongside the existing full-color icon, passed as the push notification badge, and verified during build. Existing opted-in browsers check their dedicated push registration for updates without rotating tokens. Match links and privacy remain unchanged; no API deployment needed.

Owner acceptance: G14, test expanded picker in portrait and short landscape; G16 and G15 remain open. Reopen or update Arcade on Android, then receive a new background match notification and verify the small arcade cabinet badge and correct match deep link. Browser/Android may choose its own fallback icon; real-device appearance is not verified locally.

Design discussion only: combine active/pending multiplayer and solo saves into In Progress cards, keep individual matches keyed by match ID, show turn/opponent/unread and pending invitation share, reserve game-level pins, and keep My matches as management/history rather than duplicating active cards. Confirm before changing the lobby and sidebar. Next: Milestone 1 item 3.

Local validation: 253 unit and 154 browser tests passed, including 40-option picker stress tests and opted-in push registration refresh. Production-configured build, offline/32-route and release/update checks passed. Checked the cabinet badge transparency and monochrome pixels. Existing accessibility baseline findings and real-device acceptance remain open.


## December 19 — Unified multiplayer progress and app reentry (0.19.0)

Owner accepted the Android notification badge from v0.18.4. In Progress now includes active/pending matches alongside solo saves in both lobby and drawer. Your-turn matches sort first, then solo saves, then waiting matches; multiple matches of one title remain separate, with game-level pins, multiplayer glyph, opponent/status/unread and pending-share control. My matches in the drawer replaces the lobby Multiplayer matches section and retains all-match management, finished/cancelled history and unread updates (including from completed matches). The header navigation trigger marks unread updates; old lobby match links open the new modal. The game-specific list remains and polls independently of the selected board, so opening or dismissing My matches no longer switches to solo; explicitly selecting another match or removing the current match changes selection. Offline cards stay visible when already loaded, while match open/share/remove are disabled. No API or save schema changes. Later consider history filtering/search or a standalone history screen if usage warrants it.

Screensaver: returning from background, BFCache restore, standalone touch-app focus, or explicit matching push-click message dismisses only the screensaver and resets its idle/reminder countdown. The dedicated push worker signals the matched client without adding private data or replaying an input. Owner needs to verify both Android launcher return and fresh notification tap with the screensaver already active; existing result/settings dialogs must remain usable.

Next: owner acceptance of unified progress/history (G17), screensaver reentry (F1), picker (G14), cross-browser invitation recovery (G15) and section persistence (G16); then Milestone 1 item 3 signed-in continuity.

Guest recovery discussion only: a guest who closes their last incognito window loses the browser-local identity; the join link cannot reclaim a consumed seat. Consider guest-owned recovery codes or authenticated migration first; a host-assisted guest-only seat transfer for private two-player games requires single-use expiry, atomic revocation, confirmation and fairness/privacy review, and cannot prove the original player returned. No implementation in this release.

Local verification: 254 unit tests, 158 full-suite browser checks before the per-game list fix and 44 affected checks on the final build (including current-match preservation, foreground/push wake, scoped axe and layout checks). Production build, offline/32-route and release/update checks passed. Reviewed 320px, 360px, 768px and 1280px lobby/drawer layouts; physical-device reentry still needs acceptance.


## December 19 — Multiplayer priority and guest seat re-invitation (0.20.0)

In Progress now precedes Pinned in the lobby and drawer. All multiplayer matches precede solo saves: your turn, invitation pending (including guest re-invitation), then waiting for opponent, newest first within each group. Host-only Re-invite guest in the game menu confirms explicit seat reassignment, immediately revokes the former guest credential and pauses gameplay. A new 48-hour, single-use, encrypted seat-specific link opens the existing match with its board, turn and private game state preserved; host can re-share from any authenticated browser or rotate it. Replacement is unavailable for signed-in opponents, finished games and ambiguous older host identities. No tokens in match lists, ordinary match responses, profiles or notifications. Backend-first rollout protects older frontend clients. Future multiplayer tables may support host-directed re-invitation to individual seats; forced signed-in replacement and lost-account recovery remain separate post-v1 policy decisions.

Owner acceptance G18: verify multiplayer ordering and section priority, host confirmation/cancel, immediate old-browser revocation, share/recover/rotate and same-seat continuity in a fresh incognito browser, reject obsolete and reused links, and verify the signed-in opponent is ineligible. Real-device acceptance remains separate from automated verification; existing G14–G17 and Milestone 1 continuity gates remain open.

API: direct main commit 5d2102a, [Cloud Run workflow 50509091206](https://github.com/davidlwatsonjr/arcade/actions/runs/50509091206) succeeded. All 28 API tests passed, including old-guest outstanding watch revocation, stale/reused links and hidden state. Production smoke with disposable guest identities verified creation, reservation/revocation, link recovery, obsolete/reused link rejection, same-seat restore, board preservation and resumed moves. Frontend: 254 unit tests, relevant multiplayer/order/invitation browser regression, production build, offline/32-route and release/update verification passed. Full CI and owner acceptance are separate gates.


## December 21 — v1 acceptance automation (test-only branch)

The owner approved the four-phase automation plan. The 101 acceptance IDs are tracked in acceptance/requirements.json against existing browser/unit/API evidence. Added a non-deploying PR workflow with artifacts, loopback-only Auth/Firestore integration for save conflicts and the five multiplayer lifecycles plus guest reassignment, Firefox/WebKit smoke checks, five representative gameplay/reload browser regressions, and a read-only scheduled/post-deploy production smoke. No production changes or version bump.

Local baseline: 254 frontend unit tests, 28 API tests, production-shaped synthetic-config build and offline/32-game verification passed. Playwright browser executable/download unavailable locally; browser suite and release check require CI. All seven loopback Auth/Firestore integration tests passed locally (save conflict, five games, guest recovery). Cross-browser jobs require CI validation. Do not mark remaining requirements complete. See acceptance/README.md and generated report for next steps: broader browser-to-emulator integration, remaining natural-play cases, notification/offline and release lifecycle, accessibility deltas, production latency/usage and owner device checks.

Release check now optionally serves three independent immutable builds (acceptance/independent-release.sh), and asserts a naturally played board survives upgrade, offline reload and deferral. CI browser validation pending.

Added browser-to-emulator email-link sign-in and same-account save sync/third-account isolation plus a PR accessibility delta gate comparing actual base and candidate reports by game, rule and target. Both require CI browser validation. Existing findings are not waived or considered conformant.

First PR CI run 50845606415: emulator job and Firefox compatibility passed. WebKit passed 7/8 checks; existing Spades layout overflows at 360px. Keep the assertion and release gate; diagnose and repair in a separate approved UI change (no production code changes in this PR). Added overflow diagnostics for the next run. Chromium job still pending at this checkpoint.

### December 21 — PR #4 CI remediation (0.20.1 candidate)

Run [50847279247](https://github.com/davidlwatsonjr/arcade/actions/runs/50847279247): 254 unit, 28 API, 7 backend emulator cases, real browser emulator sync/offline divergence/keep-device/identity isolation, independent release, and Firefox 8/8 passed. Chromium: 164 passed, 1 skipped (emulator-only), 1 failed (Memory fixture). WebKit: 7/8, Spades page 487px at 360px. Failure artifact confirmed Memory played a shuffled deck (two pairs after six attempts); seed before app mount, assert each matched pair, and verify mid-game reload. Spades table now has explicit width, shrinkable grid tracks and wrapping seat labels; existing page overflow assertion retained and seat bounds checked at 320/360/1280. Version 0.20.1 is a patch candidate; no engine, save or API change. Local browser executable unavailable; new CI required before merge, deployment verification and owner acceptance. Accessibility baseline comparison was skipped following the Chromium failure; it remains a gate.

CI run [50865466287](https://github.com/davidlwatsonjr/arcade/actions/runs/50865466287) confirmed 165 Chromium browser tests passed (1 intentionally emulator-only skipped), WebKit and Firefox each 8/8, emulator and independent-release checks passed. Accessibility delta failed because the base and candidate separately shuffled cards, producing different rank-specific targets and violation counts. Both audits now run the identical test harness and checked-in seeded opening-card fixtures (actual engine-generated states) against their respective builds. Both JSON reports retained; exact rule/target regression check unchanged. CI must confirm the comparable audits pass before merge; known accessibility issues remain open.

## December 23 — production smoke repair

[Run 51338780143](https://github.com/davidlwatsonjr/arcade/actions/runs/51338780143) verified frontend 0.20.1 and routes but failed the API /healthz request with an HTML 404. The Cloud Run deployment log and live /v1/saves JSON 401 confirm the configured service URL is correct (https://arcade-api-82074668769.us-east1.run.app). The /healthz response differs from the application's normal JSON 404; the exact upstream reason is unconfirmed. Added /v1/health as a public alias, retained the legacy route, require the exact health identity in both smoke scripts, and verify the actual service URL after API deployment. All existing smoke assertions remain; no gameplay, auth, data, or version changes. PR #5 merged after [full acceptance CI](https://github.com/davidlwatsonjr/arcade/actions/runs/51341047772) and API CI passed. [API deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/51342595622) confirmed revision arcade-api-00013-h8g at 100% traffic, with post-deploy health and 401 checks passing. [Full production smoke](https://github.com/davidlwatsonjr/arcade/actions/runs/51342989003) passed on frontend 0.20.1 / 54bb19d8e9c98f5bd792c4535511a28388cb9960. This is not v1 owner sign-off.

## December 23 — Shared visual regression pilot

Reuse the existing Playwright and axe acceptance infrastructure for deterministic settings/picker captures and shared chevron geometry. Candidate and PR-base screenshots at fixed phone, tablet and desktop widths, plus pixel delta artifacts, support visual review; the geometric and accessibility regressions remain hard checks. No new runtime dependencies, app code or version changes. See acceptance/README.md. Physical-device verification and the existing acceptance gates remain open; CI must confirm the pilot.

## December 25 — Privacy policy (0.20.2)

Public [Privacy Policy](https://arcade.davidlwatsonjr.com/privacy/) follows the Arcade wordmark, purple palette, typography and rounded panels. Linked from the global footer and account dialog; discoverable in sitemap and cached for offline navigation. Describes guest and signed-in data, multiplayer invitations, push and request-based data access/deletion. No API or save-schema changes. Verify acceptance workflow, Pages deployment and exact production URL; owner registers URL in Google Cloud Branding. In-app account export/deletion and multiplayer retention remain open.

## December 25 — Standardized social preview (0.20.3)

Open Graph previews on the lobby and all game pages now use `/og-image.png`, rendered from the existing canonical screensaver/favicon SVG at build time. The square 512×512 PNG preserves social-crawler compatibility; metadata includes dimensions, format and alt text. Build verification checks the exact rendered bytes against the SVG and metadata on every generated game route. Launcher/install icons and the monochrome notification badge remain unchanged. Verify acceptance, Pages deployment and the live image/metadata.

## December 25 — Large solo saves and PWA metadata

Spider retains 150 full-board undo snapshots. A deterministic legal 13-move game already exceeds the old 64 KiB serialized-envelope cap; 150 moves produce 814,489 bytes. The browser rejects the PUT before issuing any HTTP request, so successful GETs can coexist with the retry warning and no console error. The API independently enforced the same cap. Share a 900 KiB bound for existing schema-v1 string envelopes, retaining the original bound on arbitrary legacy objects. Preserve exact board, full history, account scoping and optimistic conflict handling; no data migration or reset. Add standard mobile-web-app-capable metadata alongside the legacy Apple fallback. Old browser versions must update to sync large saves. Large snapshots also increase polling bandwidth; track potential lossless storage/transport optimization separately instead of risking the established save contract.

Regression coverage: long Spider board round-trip, existing local-only progress upload and second-device restore/undo, other history-heavy engines, oversized rejection, revision conflict and real Firestore emulator round-trip. Owner should update and resume the affected game (without clearing data) and confirm Synced and cross-device recovery. CI and deployment evidence are separate gates.

## December 25 — Canonical terminology and bidirectional catalog sorting (0.21.0 candidate)

The cross-cutting terminology audit covered the lobby, drawer, Profile, Statistics, game menu and multiplayer invitation copy, plus current README and roadmap language. [GLOSSARY.md](../GLOSSARY.md) is the authoritative product vocabulary, linked from AGENTS.md; historical release notes and existing storage identifiers remain unchanged.

| Previous wording | Canonical term | Meaning |
|---|---|---|
| Most Played; Launches; Game Launches; play counts | Launches | Game openings, not refreshes or completed rounds. |
| Active Play Time; Play time; Time | Time Played | Recorded active play duration, excluding idle and non-playing states. |
| Pinned Games; favorites (in preference docs) | Pinned | Game-level pins shared by lobby and drawer. |
| View play statistics | View statistics (feature: Statistics) | Opens the Statistics modal. |
| Match menu | Game menu | The shared three-dot game actions menu. |

All Games supports Name, Category, Launches and Time Played in either direction. Numeric metrics default high-to-low; Name and Category default A–Z; ties stay alphabetical. Grid/List, search/filter, pins and In Progress ordering are preserved. The drawer shares the catalog projection. Statistics has matching metric names, independent bidirectional sorting, accessible column sort state and bars for the selected metric. No API, save schema, counter semantics or historic backfill changes. Existing synced sort preferences remain compatible; criterion and direction are stored atomically using the same preference. The shared select now assigns focus synchronously on opening to avoid a keyboard timing race.

Local evidence: 260 unit tests; production-configured build, offline/32-route verification, release/update and five focused browser tests passed on the final sorting UI (both metrics/directions, legacy preference and reload, drawer ordering, keyboard, scoped axe and 320–1366px geometry). Phone, tablet and desktop screenshots reviewed; no clipping in changed controls. Existing game accessibility findings remain; acceptance CI, deployed version and physical-device/real-account verification are not claimed. Owner acceptance: exercise both metrics and directions, grid/list, search/filter and reload on phone and desktop; confirm the preference follows a second signed-in device and progress/pinned sections are unchanged.

The initial [acceptance run](https://github.com/davidlwatsonjr/arcade/actions/runs/51741359154) passed all four jobs. Reconciled with the 0.20.4 large-save fix from PR #14; retained both handoff entries and the 0.21.0 minor version. Fresh acceptance is required on the combined head before merge.

## December 25 — Expired invitation management (0.21.3 candidate)

Expired pending invitations show Create new invitation and Remove invitation instead of obsolete sharing controls, including the board and lobby/drawer invitation dialog. Original hosts can renew a fresh 48-hour token on the same match (guest links remain browser-local, account links encrypted); replacement-seat renewal preserves board, turn and private state within the existing eligibility window. Remove confirms cancellation and hides the match. No new account requirements or permission expansion. The new API expiry field is optional for legacy documents; deploy API before relying on the new action. Old clients continue to interpret original creation-based expiry until updated. Track G15/AR-004 (#20) and G18/AR-019 (#35); unit/API, browser and release verification are recorded in PR evidence; full acceptance CI, production and owner verification remain open.

## December 25 — Spider Solitaire play polish (0.22.0 candidate)

Tracked in [#40](https://github.com/davidlwatsonjr/arcade/issues/40). Spider now uses a compact ten-column table with readable suit/rank faces, tighter hidden-card stacks, numbered columns, visual run progress, live move/stock counts, and distinct source/destination highlights. Hint cycles legal transfers and a legal stock deal, preferring exposed-card improvements; the same rule checks drive Learning Mode, the stock button and exact no-legal-move feedback. A stuck board is not automatically lost: undo remains available, and confirmed Resign ends play without incrementing wins or appearing In Progress. Replay this deal retains the original layout for new games and older saves whose opening survives in undo; older truncated saves without an opening cannot replay exactly. Confirm replay/new deal when replacing active progress. One optional opening snapshot and resignation flag are additive to the existing save, not a migration or new API contract. The 150-position undo bound is unchanged.

Local evidence: all 268 unit tests passed on the sequential rerun; production-shaped build, offline/32-game verification, release/update check, long-save cross-device browser coverage and focused gameplay/responsive tests passed. Scoped Spider axe passed after including visible card ranks in accessible names. Reviewed phone, tablet and desktop opening/hint captures; full regression/acceptance CI and actual-device/deployment verification are separate gates. The initial local wide run collided with concurrent Playwright artifact outputs; all six affected cases passed on isolated reruns. The initial [acceptance workflow](https://github.com/davidlwatsonjr/arcade/actions/runs/51877951694) passed all four jobs. Reconciled PR #41 with the 0.21.3 expired-invitation release (PR #42), preserving both changes and the 0.22.0 minor version; fresh acceptance on the combined head is required. Owner acceptance: play one-, two- and four-suit deals; verify rank readability, selected/destination cues, undo, blocked stock, stuck feedback, resignation, and exact replay on phone and desktop. Daily/shared deals, deeper records and solvability-based difficulty remain ideas, not release requirements.

## Multiplayer Hangman — 0.23.0

Issue #36 expands multiplayer Hangman to canonical 3–32-character words or phrases (at least three ASCII letters). Spaces are preserved in masked views and ignored when solving; the server still validates each action and never includes the secret in the guesser's active view. The gallows remains visible through waiting, setting and guessing. The setter sees the guess budget, underlined correct letters and missed-letter history instead of an inactive keyboard. Phrase tiles group by word and wrap long words as needed.

Local client and API tests, production build and offline verification passed. The local browser executable was absent and its download was blocked; Chromium layout screenshots, axe checks, and emulator lifecycle are covered by the non-deploying acceptance workflow. Physical-device and production acceptance remain open on #36.

The Hangman browser tests passed on acceptance run 51878071537; a separate layout fixture race occurred when it reused one match ID for two games. The fixture now uses distinct match IDs. Reconciled with the independently delivered Spider and expired-invitation changes; fresh CI and production verification remain required.

## Lobby discovery and visual polish (AR-002 / #18)

New & Improved is a curated, date-bounded game selection shared by the lobby and drawer (14 UTC calendar days, maximum six titles, newest first), below In Progress and Pinned and above All Games; it disappears when empty. The dated game metadata is maintained with material game releases, not inferred from routine fixes. Grid view uses compact single-row horizontal scrolling outside All Games, which retains its wrapping grid. List mode, personal/match order, account-scoped disclosure preferences and offline access remain unchanged. All Games now owns its search, category filters and sort controls; both search fields use an inline clear icon with stable input width. What's New uses Arcade's dark palette and footer link color, including when the OS prefers light colors. Programmatically focused structural destinations no longer display outlines; real keyboard controls retain them.

Local evidence: 272 unit tests, configured build, 33-game SEO/offline verification and release/update checks passed. Focused lobby, search, drawer and accessibility tests passed after correcting the repeat-focus setup in the new rail test. Reviewed phone (360/390px), tablet (768px) and desktop (1366px) captures, including the catalog and release dialog. Full acceptance CI, deployment and owner-device verification are separate gates. No API, gameplay, storage schema or version-field changes.

## Lobby section order (AR-002 / #18)

The default order is In Progress, New & Improved, Pinned, All Games. The drawer follows the shared catalog group order. Disclosure IDs and persistence are unchanged. Settings > Lobby supports optional section ordering using accessible up/down controls and Reset to Default. The three collapsible section IDs are saved atomically as a synced profile preference (guest local); All Games stays last, absent groups retain their positions, and browser-local disclosure choices remain independent. Regression coverage checks both surfaces. Initial PR #57 default-order CI passed. Customization: 277 unit and 10 lobby/sidebar browser tests, configured build, offline/SEO and release checks passed. Browser coverage includes guest persistence, signed-in remote reconciliation and sync, reset, keyboard focus, 44px targets, and scoped axe. Reviewed 360px phone, 768px tablet, and 1366px desktop settings screenshots. Fresh full CI and physical-device acceptance remain required for the updated head.

## Lobby section order sync correction (AR-002 / #18)

After PR #57 the owner reported that a moved section reverted after saving preferences. Reproduced with a synthetic signed-in profile: delay the first PUT, move again, then simulate a legacy client rewriting the shared profile without the new key. The local order reverted before cloud acknowledgement. The fix keeps an account-scoped order copy with a unique pending edit identity; only its exact acknowledgement clears the pending state, and a confirmed order survives legacy omissions. Genuine remote updates still apply when no edit is pending; older positive cloud revisions are retried rather than applied. No default order, guest storage, disclosure, gameplay, or API changes. The exact production-session cause is not confirmed.

Local verification: 277 unit tests, 12 lobby/sidebar/live-sync browser tests (including failing-before/passing-after race, stale read, cloud persistence, unrelated preference retention and reload), configured build, offline/SEO and release checks passed. Fresh CI, deployment and owner retest are required.


### AR-022.1 — Arcade display name
Issue [#59](https://github.com/davidlwatsonjr/arcade/issues/59) adds editable Profile display name with a separate UID-scoped revisioned record and authenticated read/write API. No provider-name change, discovery, bulk Profile migration or Match name integration (#60 follows). Additive storage; backend-first rollout and frontend-first rollback, with separate authorization. PR #65 passed CI and was merged at 8cc0b6d; API deployment succeeded. See #59 for frontend deployment/smoke and owner identity/device acceptance evidence. Existing v1 gates and unrelated profile preference fixes remain intact.

For the #59 retry report, the client now uses AbortController directly so browsers missing `AbortSignal.any` can request the name. Edit stays disabled until the server returns a revision. Confirm on the affected device with real Google sign-in, then save and reopen on a second device. If Retry still fails, record only browser version and whether the GET was sent and its status. A 401 can also indicate a failed Firebase Admin user lookup during revocation checking. Verify the API runtime identity has `firebaseauth.users.get` before diagnosing a provider issue. Successful save sync alone does not exercise that permission.

### AR-022.2 candidate — authoritative Match names
[#60](https://github.com/davidlwatsonjr/arcade/issues/60) uses server-resolved account names on new seats and both seats in new Rematches. Existing names remain snapshots; guest Nicknames and invitation/ownership semantics are unchanged. The client preview is advisory and a missing preview does not prevent link play. Verify real HTTP/emulator and browser evidence before release; #19–#21 and #27 remain independent gates.

### AR-022.3–.6 — Friends, Direct match invitations and notifications (v1.1.0)

[#61](https://github.com/davidlwatsonjr/arcade/issues/61)–[#64](https://github.com/davidlwatsonjr/arcade/issues/64) expose the private foundations merged in PRs #67 and #78–#80 through one authenticated API (`server/src/friends/http.js`) and the Friends view (`src/friends/`). [FRIENDS-FOUNDATION.md](FRIENDS-FOUNDATION.md) is the contract; [server/README.md](../server/README.md) has the API, kill switch, rollback and deletion procedure.

- Released 2026-12-31 in [PR #164](https://github.com/davidlwatsonjr/arcade/pull/164) (`c30ffe1`) with `FRIENDS_ENABLED=true`. Both deployments and the production smoke check passed.
- There is no migration, composite index, scheduled job, TTL policy, new secret or new permission.
- Guest play, link Invitations, re-invitation, Rematch and existing Matches are unchanged. A Direct match invitation creates an ordinary Match when it is accepted.
- Owner acceptance passed on 2026-12-31 in production: the two-account, two-device flow, a real-device Friends notification and a link Invitation. #39 and #61–#64 are closed.

## December 30 — Notifications and email sign-in in the installed iPhone/iPad app (#96)

iOS and iPadOS offer web push only to Home Screen web apps, so a browser tab now shows install guidance in Settings > Gameplay instead of hiding the setting. On WebKit the push worker handles every push itself and always shows a notification, including while Arcade is visible, because Firebase stays silent then and WebKit can revoke the subscription. Unrecognized payloads show a generic notice that opens the lobby. Chromium and Firefox behavior is unchanged. Routing no longer needs `URL.parse`.

Emailed links open in the browser, whose session the installed app cannot share. The installed app accepts a pasted link, and the browser landing page can copy it without using it. Account matching rules are unchanged. Verification codes are a separate deferred initiative, AR-025 (#97).

Owner acceptance on a physical iPhone or iPad: guest and pasted-link sign-in in the installed app, background and foreground delivery, tapping through to the correct match, and continued delivery after several foreground pushes. Browser tests emulate the iPhone user agent in Chromium; they do not prove Apple push delivery.

### Follow-up — full notification reset (#96)

Owner test on iPadOS 27.3.1 with v0.31.18: pasted-link sign-in passed, but no notifications arrived although Arcade showed them as on. Turning them off and on did not help; removing and re-adding the Home Screen app did. A stale browser subscription is the likely cause, not proven. Turning off now also unsubscribes the browser, so turning on creates a new subscription. Arcade also re-registers when the browser has dropped the subscription, and explains when an account change turned notifications off. The toggle stays in Settings because it applies per device and also serves guests.

## December 30 — No push for a match you are viewing (#109)

WebKit must show every push it receives, so the server now decides. An open match renews a watch record (`arcadeMatchWatches`, one per player: last open match and time). When the opponent moves, the API checks that record. If the recipient has notifications on and was just watching, it waits up to 2.5 seconds (4 for a rematch) for the existing read acknowledgement and skips the push once it arrives. No acknowledgement, a failed lookup or no recent watch always sends the push. The watch record only decides whether to wait, so a stale one delays a push and never drops it.

Reads count per player, not per device: a match left visible on one device also silences the others. A rematch started more than two minutes after the last game can still notify a player on the finished board.

The mover's response waits with it: normally one round trip while both play, and once for the full limit after an opponent leaves. Android and Firefox still also suppress a push while Arcade is visible. Owner acceptance: play with the match open on iPhone and see no notifications, then leave the app and receive the next one.

## December 31 — v1 readiness review (#27)

All 101 acceptance rows were compared with existing evidence. Coverage is now 88 covered, 11 partial and 2 manual, with no gaps. Coverage is not a pass: rows still name the device or owner check they need.

- **Defect fixed:** if the reply to turning notifications on was lost, signing out could not turn them off, and the old account's generic notifications could still reach that device (F5). The device is now recorded before the request, and ownership is checked again when it finishes.
- **Defect fixed:** marking a match update as read could drop keyboard focus when the page was busy.
- **Accessibility triage (J4):** Wordle results are exposed to screen readers, and the Spades, Hearts and Solitaire text that failed contrast now passes. Accepted for v1: card buttons are named in words ("Queen of hearts") rather than by their printed "Q♥", and overlapped FreeCell cards expose 23 of the recommended 24 pixels.
- **Security (J5):** production dependencies have no known advisories. The Vitest 3 test runner has development-only advisories that need a major upgrade; it is not part of either deployment.
- **Latency (J2):** in the local benchmark, subscribed opponents received moves in 3 ms at p95 with 100 simultaneous matches, so the application adds little delay. This excludes Firestore, network and cold starts. Production p95, error rates, quotas and cost still need the cloud console.

Still partial or manual: B1–B3 and B5 need a real update on installed devices; F1–F4 need real notification delivery; I21 needs a physical drag check; J1, J2, J5 and J6 close with the release decision.

## December 31 — v1.0.0 released (#27)

The owner completed the [v1 checklist](https://github.com/davidlwatsonjr/arcade/issues/27#issuecomment-8242943324) on real devices, reviewed production, accepted the known limitations and approved the release. All 101 acceptance rows are now covered; some keep a note about an accepted limitation or an optional physical check.

- **Release:** [#133](https://github.com/davidlwatsonjr/arcade/pull/133), [v1.0.0](https://github.com/davidlwatsonjr/arcade/releases/tag/v1.0.0). It contains no app or API code changes since v0.34.3.
- **Verification:** the [deployment](https://github.com/davidlwatsonjr/arcade/actions/runs/52900520148) and [production smoke check](https://github.com/davidlwatsonjr/arcade/actions/runs/52901855358) passed on build `f7f5864f`: exact version live, API healthy, anonymous saves refused. The live footer, What's New and a game page were also checked in a browser.
- **Accepted limitations:** card buttons are named in words; overlapped FreeCell cards expose 23 of 24 pixels; Wordle is 1 pixel too wide at 320 pixels with 200% text; the test runner has development-only advisories; opening an invitation link while already offline is not automated.
- **Reading production latency:** the API holds an open match's update request for up to 20 seconds, so p95 near 20 seconds is expected while matches are open. Judge other requests separately.

## January 1, 2027 — shared foundation for later two-player games, server part (AR-012, #187)

The API now has one list of games with private matches. A later game adds its rules there; dealing, privacy, turns, a phase where both players act, rounds, events, rematches and re-invitation are shared. Players see no change, and no game was added. The six current games keep their stored fields, responses, events and notifications, checked against matches recorded from main before the change.

See "Add a two-player game" in [server/README.md](../server/README.md). Deployed and verified as API build `520a389` ([run](https://github.com/davidlwatsonjr/arcade/actions/runs/53064255892)). Next: the games whose polish the owner has accepted.

**Client part.** One list in `src/multiplayer/games.ts` feeds the lobby, Friends, match lists and push. `src/multiplayer/boards.tsx` loads a later game's board and gives every board the same props. A test fails if the client offers a game the server does not have. A match link for a game this version does not support now asks for an update and keeps the link; before, it silently opened solo play. Until the first later game, its board path is covered only by unit tests with a test board, not in a browser.

## January 1, 2027 — private Checkers matches (AR-012, #155)

The first later game on the shared foundation. The rules moved unchanged to `server/src/checkers`, where solo and matches share them, and the board is one component for both. A turn is one action with its whole path: jumps stay on the player's screen until the chain is complete, so a refresh returns to the last accepted board and the opponent never sees half a turn. Each player sees the board from their own side.

Shared client changes for every later game: the result dialog can show why the game ended, the focus moves to the new board after a rematch, and the match page's button style no longer reaches into a board. The API part was deployed first. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#155](https://github.com/davidlwatsonjr/arcade/issues/155).

## January 1, 2027 — private Yahtzee matches (AR-012, #128)

The rules moved unchanged to `server/src/yahtzee`, where solo and matches share them. The server rolls; a player sends only which dice to hold or which category to score. Dice chosen to hold stay on the player's device until the next roll, so a refresh returns to the last accepted roll and never gives another one. The opponent sees every roll and which dice were held, and the last score keeps its dice.

Solo and matches share the dice and the scorecard (`src/games/yahtzee/parts.tsx`). Two cards do not fit a phone, so below 800 px one card shows at a time and both totals stay visible; rolling brings the player's own card back. The API part was deployed first. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#128](https://github.com/davidlwatsonjr/arcade/issues/128).

## January 1, 2027 — private Battleship matches (AR-012, #129)

The rules moved unchanged to `server/src/battleship`, where solo and matches share them. Both players place a fleet at the same time, in either order. An unfinished layout stays in that browser tab, also after a refresh, until Ready sends it; nothing about it reaches the server or the opponent before. The server answers each shot with miss, hit or the sunk ship, and never says which ship an unfinished hit belongs to. Both fleets show when the match ends, including after a resignation, if they were placed.

Solo and matches share the grids (`src/games/battleship/Waters.tsx`) and the placement screen. Boards now also get the match `id`, for what they keep on the device. The API part was deployed first. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#129](https://github.com/davidlwatsonjr/arcade/issues/129).

## January 1, 2027 — private Go Fish matches (AR-012, #159)

The rules moved to `server/src/go-fish`, where solo and matches share them, and solo plays as before. The server shuffles and draws, and a player sends only the rank to ask for. Each player gets only their own ranks, the number of cards the other holds, the stock count and the books. A drawn card is shown to the other player only when it was the rank asked for. The opponent gets one notification for each finished turn, however many asks succeeded.

Solo and matches share the table (`src/games/go-fish/Table.tsx`) and the texts. The API part is a separate pull request and must be live before this one is merged. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#159](https://github.com/davidlwatsonjr/arcade/issues/159).

## January 1, 2027 — private Backgammon matches (AR-012, #158)

The rules moved to `server/src/backgammon`, where solo and matches share them, and solo plays as before. The server rolls for the start and for every turn, and no later roll exists before it is asked for. The higher die starts and plays those two dice, in a rematch too. A player sends all moves of a turn together. Until then they stay on that device, where they can be undone; a refresh brings back the same dice without the moves. The server refuses a turn that stops early, and passes the turn when a roll allows no move.

Each player gets the match from their own side, so the client never turns the board. Solo and matches share the board and the actions (`src/games/backgammon/Board.tsx`). The API part is a separate pull request and must be live before this one is merged. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#158](https://github.com/davidlwatsonjr/arcade/issues/158).

## January 1, 2027 — private Farkle matches (AR-012, #163)

The rules moved to `server/src/farkle`, where solo and matches share them, and solo plays as before. The server rolls. A player sends only roll, bank, or the positions of the dice to keep; the selection stays on the player's device until Keep. The match keeps what just happened, so both players see a losing roll and the points lost until the next roll, also after a refresh. The opponent gets one notification for each finished turn.

Solo and matches share the dice and the actions (`src/games/farkle/parts.tsx`). The API part was deployed first. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#163](https://github.com/davidlwatsonjr/arcade/issues/163).

## January 1, 2027 — private Mancala matches (AR-012, #154)

The rules moved unchanged to `server/src/mancala`, where solo and matches share them. A player sends one of their own pits, 0 to 5 from their left; the server resolves captures, extra turns and the end. Extra turns send the other player no notification until the turn passes.

Solo and matches share the board and the sowing animation (`useSowing.ts`). Each player has their own pits in the bottom row. In a match the text and the result also wait for the last seed. The API part was deployed first. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#154](https://github.com/davidlwatsonjr/arcade/issues/154).

## January 1, 2027 — private Memory matches (AR-012, #156)

The rules for a tile moved unchanged to `server/src/memory`, where solo and matches share them. A match uses one board of 24 tiles that the server shuffles. A player sends only which tile to turn over, and the symbol of a tile that is face down never leaves the server. A pair keeps the turn; any other two tiles stay up for both players until the next player's first flip, so there is no timer.

Solo and matches share the grid (`src/games/memory/MemoryBoard.tsx`). Won pairs carry a check mark or the opponent's initial. In a match the board is sized to stay whole on the screen, because the other player can turn a tile at any time. The API part was deployed first. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#156](https://github.com/davidlwatsonjr/arcade/issues/156).

## January 1, 2027 — private Uno matches (AR-012, #130)

The rules moved unchanged to `server/src/uno`, for any number of seats, and solo and matches share them. With two seats, Skip and Reverse give the player another turn. The server shuffles, deals and draws. The opponent's hand and the stock are only counts, and only the player who drew a card learns which one it is. There is no stacking, no challenge and no penalty for the last card, which is announced to both players.

One player can act several times in a row. The view lists everything since the turn came to that player, and the board tells only what is new since it last changed. Solo and matches share the table, hand and color picker (`src/games/uno/UnoBoard.tsx`). The API part was deployed first. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#130](https://github.com/davidlwatsonjr/arcade/issues/130).

## January 1, 2027 — private Dominoes matches (AR-012, #157)

The rules moved unchanged to `server/src/dominoes`, for any number of seats, and solo and matches share them. A match is one round of two-player Block with seven tiles each. The other 14 tiles are not stored or sent. The highest double starts or, without one, the tile with the most pips and then the higher end; so a rematch does not decide who starts. The opponent's hand is only a count, also after the round, when both pip totals show.

Solo and matches share the chain, its ends and the hand (`src/games/dominoes/DominoBoard.tsx`). The API part was deployed first. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#157](https://github.com/davidlwatsonjr/arcade/issues/157).

## January 1, 2027 — private Ultimate Tic-Tac-Toe matches (AR-012, #153)

The rules moved unchanged to `server/src/ultimate-tic-tac-toe`, where solo and matches share them, and both use one board component. Seat 1 is X and starts; a rematch swaps seats. While the other player is on turn, the status says where they can play, so both see the same allowed board. `MatchMessage` can now announce the same text again, for a repeated refusal.

The API part is a separate pull request and must be live before this one is merged. Known limit: 81 cells on a phone are 27 pixels or more each, as in solo, so below the usual touch size. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#153](https://github.com/davidlwatsonjr/arcade/issues/153).

## January 1, 2027 — private Chess matches (AR-012, #126)

Solo and matches share the rules (`server/src/chess`) and the board, selection, dragging and promotion (`src/games/chess/Board.tsx`). Seat 1 is White and starts; a rematch swaps colors. A match is stored as its list of moves, and both players see the same list. Matches have no undo and no computer help. Both players see the same reason when a match ends.

The API part is a separate pull request and must be live before this one is merged. `useCardDrag` now ends a drag when its piece or card can no longer be moved, in every game. Known limits: the squares on a phone are 36 to 45 pixels each, as in solo, so some are below the usual touch size; a draw by repetition can come one move late in a rare en passant position, as in solo, and a match of more than about 9,000 moves could not be stored. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#126](https://github.com/davidlwatsonjr/arcade/issues/126).

## January 1, 2027 — private Chinese Checkers and Tonk matches (AR-012, #152, #160)

- Chinese Checkers (#152) and Tonk (#160) use the shared match flow. Their rules run on the match API (`server/src/chinese-checkers`, `server/src/tonk`), and the solo games use the same rules. Each game has one board for solo and matches (`Board.tsx`, `TonkTable.tsx`), with the match texts in `MatchBoard.tsx`.
- Chinese Checkers: each player's own checkers start at the bottom. A player without a legal move is skipped, and both are told. Tonk: one round per match with a random starter. After three reshuffles, the lower hand wins when the stock runs out again.
- `src/multiplayer/useNews.ts` holds the "tell only what is new" logic that Uno introduced. Uno and Tonk share it.
- Not verified here: screen readers, physical devices and production. Owner acceptance is open.

## January 1, 2027 — private Gin Rummy matches (AR-012, #162)

Solo and matches share the rules (`server/src/gin-rummy`), and the piles, hand and scored hands (`src/games/gin-rummy/GinTable.tsx`). A match is played to 100 points. The first starter is random, and then the starter alternates; a rematch picks one at random again. When a round ends, both players see both hands, and either can start the next round. The finished round stays readable below the board until the next one ends.

The API part is a separate pull request and must be live before this one is merged. Known limits: the order of the hand follows the setting made in solo and cannot be changed from a match; on phones up to 360 pixels wide, the message below the actions can need a short scroll. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#162](https://github.com/davidlwatsonjr/arcade/issues/162).

## January 1, 2027 — private Cribbage matches (AR-012, #161)

Solo and matches share the rules (`server/src/cribbage`), and the table, hand and scoring list (`src/games/cribbage/CribbageTable.tsx`). A match is played to 121 points and ends at once when a player gets there. The first dealer is random, and then the deal alternates; a rematch picks one at random again. Both players send two cards to the crib at the same time, and neither sees what the other sent before the crib is counted. When a hand ends, either player can deal the next one. The finished hand stays readable below the board until the next one ends.

The API part is a separate pull request and must be live before this one is merged. Known limits: on phones up to 340 pixels wide the hand moves down once, when the first card of a hand is played; a long name is cut off below the cards on the table, and shown in full elsewhere. Not verified yet: a match on real phones, and with a screen reader. Deployment and acceptance evidence is in [#161](https://github.com/davidlwatsonjr/arcade/issues/161).

## January 2, 2027 — solo Gin Rummy to 100 points (#212)

A solo game now ends when a round is over and a side has 100 points, as a match does. The winner is always worked out from the saved scores (`gameWinner`), so the save has no new field and older versions can still read it. A save that already has 100 points plays its round out; between rounds it opens on the final result. A tie at the top, which only an older save can hold, gets another round. **New game** replaces **Reset match** and asks first while a game is in progress. The server is unchanged; a unit test checks that solo and matches use the same winning score. Not verified: physical devices, and a signed-in sync between two devices.
