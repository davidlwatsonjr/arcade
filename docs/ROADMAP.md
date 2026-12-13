# Arcade — Unified Product Roadmap

Updated December 12, 2026. The numbered phases are the implementation order. Phases 3 through 6 are approved to proceed in sequence. Phase 3 is live and production-verified.

## 1. Existing multiplayer production validation and stabilization — Critical

- **Status.** Google account recovery and physical-phone reconnect passed for both titles. The rematch handoff finding was addressed. Representative production monitoring remains open. See the handoff for release evidence.
- **Scope.** Tic-Tac-Toe and Connect Four, guest and Google identity, account recovery, reconnect, overlapping matches alongside a solo save, rematches, mobile and keyboard usability, live stability.
- **Dependencies.** GitHub Pages, Cloud Run, Firebase Authentication, Firestore, a signed-in test account and a physical phone for final acceptance.
- **Acceptance.** Two isolated sessions can create, join, move, finish, rematch and reconnect with the correct seat, board and turn. A Google user can recover the same match in a fresh browser. Separate identities see their own matches. Verify competing joins, stale commands, retries and invite reuse. Record physical-device and keyboard behavior, request volume, error rates and warm/cold latency.
- **Outstanding decisions.** Confirm monitoring thresholds and expected traffic. Starting targets are foreground opponent updates below one second at p95 and reconnect below two seconds on a healthy connection, with cold starts measured separately.
- **Completion gate.** Evidence covers both titles and identity modes, real-phone reconnect and stability targets. Resolve release-blocking regressions or record an approved exception.

## 2. Match list visualization and completed states — High

- **Status.** Complete. Deployed through GitHub Pages and checked in production. The handoff links the release and test evidence.
- **Scope.** Reuse one match list across lobby and game pages. Prioritize Your turn, then Waiting, then collapsible Finished. Sort each group by latest activity. Show game, opponent, activity time, and status or result.
- **Dependencies.** Existing authorized match-list response and its board, seat, outcome, timestamp and deterministic rematch ID. Keep the lobby list separate from solo In Progress and keep on-demand refresh.
- **Acceptance.** Both surfaces show equivalent states and support keyboard and narrow screens. Wins, losses, draws, resignations and invitation cancellations use explicit text. The completed card shows whether a rematch started. The rematch appears as its own active entry and the old result remains in Finished.
- **Outstanding decisions.** Revisit default history disclosure or count after real-world use. Future API formats should carry explicit result reasons and rematch relationships where the current two-player derivation cannot apply.
- **Completion gate.** Regression tests cover both surfaces, ordering and history, automated accessibility passes, and the deployed lobby and per-game controls are verified.

## 3. Match removal, resignation and lifecycle management — High

- **Status.** Complete. Match removal, resignation and invitation cancellation shipped and passed production checks.
- **Scope.** Hide a completed match for the requesting player only. For an active match require explicit Resign & remove confirmation, update the opponent's result and visibility, and support cancellation of an unaccepted invitation. Keep shared history.
- **Dependencies.** Phase 2, participant authorization, Firestore transaction and idempotency patterns.
- **Acceptance.** Guest and account owners can remove their own entries. Opponents keep their visibility and result. Confirm, cancel, stale requests, races, equivalent retries and refresh all preserve durable state and correct authorization.
- **Outstanding decisions.** Decide archive recovery, inactive-match expiry display and record retention. Review the existing 30-day inactivity cutoff, quotas and cleanup.
- **Completion gate.** Production verifies authorized hide and resign flows, with transactional and retry coverage.

## 4. In-app notifications and action-required indicators — High

- **Status.** Live. Guest notification flow verified in production. Signed-in read-state synchronization is covered by local transaction tests and awaits a two-device production check.
- **Scope.** Shared multiplayer events for opponent moves, joins, resignations, terminal results, invitations and rematch requests where applicable. Add unread counts, match highlights and direct navigation. Track unread events separately from matches needing a turn or response.
- **Dependencies.** Phases 2 and 3 and reliable authorized event/revision data. Guest support uses browser-bound identities. Google accounts already provide cross-device identity.
- **Acceptance.** Deduplicate by stable event/revision, suppress own actions and synchronize authenticated read state across devices. Verify multiple simultaneous matches, reconnect, mobile, keyboard and assistive navigation. Avoid redundant polling and measure cost and delivery latency.
- **Outstanding decisions.** Define invitation and rematch request semantics, read acknowledgement, badge prominence and retention.
- **Completion gate.** Live evidence confirms correct delivery and read-state recovery for guests and accounts under retries and multiple matches.

## 5. Magic-link authentication and cross-device recovery — High

- **Status.** Live for production acceptance. The project admin confirmed Firebase settings. Live UI and callback checks passed with mocked Firebase responses. Real email delivery, Google-account linking and cross-device recovery remain open.
- **Scope.** Add Email me a sign-in link alongside Google in Profile using Firebase web email-link sign-in. Retain optional guest play, existing Firebase UID and token handling for saves, preferences and account-owned matches. Guest matches remain browser-bound.
- **Dependencies.** Phase 1 account recovery baseline, a dedicated HTTPS completion route on GitHub Pages, Arcade's authorized domain, Firebase Email/Password and passwordless Email link settings, delivery and plan-quota check. Arcade presents the link flow for email.
- **Acceptance.** Support same-browser completion and email re-entry on another device. Keep email out of the URL, remove action parameters, handle expired or used links and offer resend. Check mobile browser and installed PWA. Demonstrate recovery of saves and account-owned matches across devices and linked Google/email sign-in with the same UID. Keep conflicts explicit and avoid merging by email address alone.
- **Outstanding decisions.** Verify provider linking behavior and conflicts in staging. Decide callback details, send limits and whether guest migration merits a separate project.
- **Completion gate.** Linked-account and cross-device tests pass before production rollout. See [Firebase email-link setup](https://firebase.google.com/docs/auth/web/email-link-auth) and [Firebase Auth limits](https://firebase.google.com/docs/auth/limits).

## 6. Browser push notifications — Medium

- **Status.** Planned.
- **Scope.** Optional browser push and notification preferences, explicit permission opt-in, subscription management, deep links and device-level unsubscribe.
- **Dependencies.** Stable Phase 4 in-app notifications and coordinated Phase 5 identity/recovery behavior.
- **Acceptance.** Supported opted-in browsers receive relevant events once, route to the correct match and honor mute, subscription cleanup and permission changes. Other users retain in-app delivery.
- **Outstanding decisions.** Select push transport, browser/PWA support, privacy defaults and rebinding behavior. Email notifications remain a low-priority consideration.
- **Completion gate.** Opt-in, unsubscribe, multi-device routing and graceful permission fallback pass live.

## 7. Expand multiplayer to additional two-player games — Medium

- **Status.** Planned. Reversi is first.
- **Scope.** Reversi forced passes first, then consider Mancala, Ultimate Tic-Tac-Toe, Checkers, Chess and Chinese Checkers. Backgammon, Farkle and Yahtzee add server-owned randomness and turn sequencing.
- **Dependencies.** Stable Phase 1 and reusable match UX, lifecycle, and in-app notifications from Phases 2–4. Phase 5 remains ahead in delivery order. Browser push is independent of adding a game.
- **Acceptance.** A new game integrates with server authority, reconnect, invites, lists, lifecycle and tests without separate match-management logic.
- **Outstanding decisions.** Select subsequent titles by demand and rules complexity. Define shared rule API and RNG where needed.
- **Completion gate.** Reversi's full production workflow and forced-pass rules pass. Use the same gate per additional title.

## 8. Private game state and multiplayer tables — Medium

- **Status.** Planned.
- **Scope.** Use Uno to prove variable seats and private hands, then Spades for fixed partnerships. Consider explicit two-human-plus-bots tables after full-human play. Battleship, Dominoes, Go Fish, Hearts, Euchre, Gin Rummy, Tonk, Cribbage and Blackjack reuse capabilities.
- **Dependencies.** Phase 7 extension model, server-only hidden state, seat-specific views and server-controlled cards, fleets and rolls.
- **Acceptance.** Players see only permitted state through play, reconnect, history and errors. Table seats, turn rules and partnerships stay consistent through retries and concurrent actions.
- **Outstanding decisions.** Define seat assignment, disconnect behavior, bots and visibility rules per title.
- **Completion gate.** Private-view tests and full live table workflow pass for the first title before broader rollout.

## 9. Asynchronous challenges — Low

- **Status.** Considered.
- **Scope.** Shared puzzles for Sudoku, Sum Logic and Wordle, shared deals for Solitaire, Spider Solitaire and FreeCell, same-seed score challenges for Snake.
- **Dependencies.** Stable share links, reproducible versioned puzzles or seeds, and scoring rules.
- **Acceptance.** Participants get comparable challenges, can resume independently, and receive spoiler-safe results where applicable.
- **Outstanding decisions.** Choose the first format and policy for hints, attempts, scoring and retention.
- **Completion gate.** The first challenge reproduces correctly across devices and publishes only intended results.

## 10. Public matchmaking, rankings and other enhancements — Low

- **Status.** Considered.
- **Scope.** Public matchmaking, rankings, chat, email notifications and real-time Snake when demand supports them. Consider a versioned shared screensaver and an occasional decorative pixel-art sprite behind the lobby header, preserving legibility and reduced-motion behavior.
- **Dependencies.** Stable private multiplayer and demonstrated usage. Public features also need abuse controls and cost review.
- **Acceptance.** Validate discovery, moderation and fairness for each approved feature. Decorative polish preserves accessibility, readability and performance.
- **Outstanding decisions.** Decide demand thresholds, moderation, ranking model, and whether a shared screensaver dependency is justified.
- **Completion gate.** Approve each experiment and release separately after impact and maintenance costs are understood.

## Game discovery

This work can run alongside Phase 5 acceptance and Phase 6 planning. Schedule All Games search before expanding the game catalog.

### All Games fuzzy search — Medium, planned

Add a search field above All Games that filters immediately as players type, with no submit step. Start with game titles. Match partial titles, ignore case and punctuation, and tolerate common misspellings. Keep the selected sort and grid/list layout. Clearing the search restores the full list. Pinned, In Progress, and multiplayer matches keep their existing scope.

**Acceptance.** Verify partial, punctuation-free, and mistyped queries, a useful empty state, and clearing the search on mobile and by keyboard. The search should work offline against the existing local catalog.

### Searchable game tags — Low, follow-up after search

Add a small curated vocabulary to the game catalog for searches such as “trick-taking,” “word,” “strategy,” or “two-player.” Include tags in the same search and give direct title matches priority if relevance ordering is added. Start with terms people use to find games. Visible tag filters can be considered separately if players need them.

**Acceptance.** Verify a tag can find several relevant games, games without tags are still searchable by title, and exact and fuzzy title searches still work.

## Continuous work

Fix regressions and review accessibility, security, offline/reconnect behavior, save conflicts and performance throughout. Preserve optional authentication, browser-local guest identity, in-game Play a friend and one nickname per browser. Keep Spades layout and rules and the lobby screensaver in the maintenance lane. Keep release evidence and the exact next action in the [handoff](HANDOFF.md). The earlier multiplayer implementation plan retains the detailed game matrix and architecture proposals.
