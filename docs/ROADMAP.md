# Arcade — Active Product Roadmap

The numbers below identify the current release sequence. Completed releases and production evidence are recorded in the [handoff](HANDOFF.md).

## 1. Verify account recovery and notification sync — High

- **Status.** Complete. The owner verified linked Google and email sign-in, recovery of existing saves and matches in a fresh browser, and signed-in notification read-state sync on the dedicated backend.
- **Scope.** Link email sign-in to an existing Google account, then sign in with email in a fresh browser. Verify the same Firebase UID, saves, preferences and account-owned matches. Open a notification on one device and verify it clears on the other while any pending turn stays visible. Include two simultaneous matches and one mobile browser or installed PWA.
- **Completion gate.** Record same-account recovery and signed-in read-state sync in production. Track any fixes before enabling browser push.

## 2. All Games fuzzy search — Medium

- **Status.** Live. The Pages rollout succeeded. The mobile browser check covered typo filtering, empty results and keyboard clearing with the network disabled.
- **Scope.** Filter game titles as the user types. Match partial names, ignore case and punctuation, and tolerate common typos. Preserve the selected sort and grid or list layout. Clearing the query restores the full catalog. Pinned, In Progress and multiplayer retain their existing scope.
- **Completion gate.** Verify representative queries, a useful no-results state, clear behavior, mobile layout, keyboard use and offline operation.

## 3. Browser push notifications — Medium

- **Status.** Awaiting Cloud Messaging setup. Retrieve the public Web Push certificate for the dedicated Firebase project and verify that the Cloud Run runtime can send via FCM.
- **Scope.** Add explicit opt-in, match deep links, mute preferences and device-level subscription management. Keep in-app notifications available across permission states.
- **Decisions.** Select transport, supported browsers and installed-PWA behavior, privacy defaults and subscription rebinding.
- **Completion gate.** Verify delivery and deduplication, unsubscribe, multi-device routing and graceful handling of denied or revoked permissions in production.

## 4. Expand two-player multiplayer — Medium

- **Status.** Reversi server rules are on main and passed 14 API tests. The push workflow skipped deployment. Run the API workflow on main, verify match creation, and release the frontend after that check.
- **Scope.** Reuse server authority, invites, match lists, lifecycle, reconnect and notifications. Consider Mancala, Ultimate Tic-Tac-Toe, Checkers, Chess and Chinese Checkers next. Backgammon, Farkle and Yahtzee need server-owned randomness and turn sequencing.
- **Completion gate.** Reversi passes rules and full production workflow checks. Apply the same gate to later games.

## 5. Private game state and multiplayer tables — Medium

- **Status.** Planned after the two-player extension model is proven.
- **Scope.** Start with Uno for variable seats and private hands, then Spades for partnerships. Decide table seating, disconnect behavior and bots. Consider two-human-plus-bots after full-human play works. Battleship, Dominoes, Go Fish, Hearts, Euchre, Gin Rummy, Tonk, Cribbage and Blackjack can reuse the resulting capabilities.
- **Completion gate.** Validate server-owned hidden state, seat-specific views, concurrent actions and the first full live table workflow before expanding.

## 6. Searchable game tags — Low

- **Status.** Planned after Phase 2. Revisit priority if title-only search leaves common searches unanswered.
- **Scope.** Add curated catalog tags such as trick-taking, word, strategy and two-player. Include tags in the existing search. Consider visible tag filters if usage justifies them.
- **Completion gate.** Verify tag searches find relevant games and partial and fuzzy title searches still work, including games without tags.

## 7. Asynchronous challenges — Low

- **Status.** Considered.
- **Scope.** Shared puzzles for Sudoku, Sum Logic and Wordle, shared deals for Solitaire, Spider Solitaire and FreeCell, and same-seed Snake challenges. Decide hints, attempts, scoring and retention.
- **Completion gate.** Prove the first versioned challenge reproduces across devices, supports independent resume and shows only intended results.

## 8. Public multiplayer and optional enhancements — Low

- **Status.** Considered as demand supports them.
- **Scope.** Public matchmaking, rankings, chat, email notifications and real-time Snake. Also consider a versioned shared screensaver and occasional decorative lobby pixel art.
- **Completion gate.** Review abuse controls, moderation, fairness and cost before public features. Preserve reduced-motion behavior and legibility for lobby polish.

## Continuous work

- **Production monitoring.** Baseline request volume, error rates, latency and cost. Measure cold starts separately. Initial working targets are under one second at p95 for foreground opponent updates and under two seconds for reconnect on a healthy connection.
- **Maintenance.** Address regressions, accessibility, security, offline and reconnect behavior, save conflicts, Spades layout and rules, and the lobby screensaver. Preserve optional accounts and browser-bound guest identities.
- **Lifecycle refinements.** Use real usage to revisit history disclosure, archive recovery, inactivity and retention, quotas, notification badges, and invitation or rematch semantics. Adopt explicit result and rematch metadata as new games require it.
