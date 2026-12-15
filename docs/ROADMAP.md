# Arcade — Active Product Roadmap

The numbers below identify the current release sequence. Completed releases and production evidence are recorded in the [handoff](HANDOFF.md).

## 1. Browser push notifications — Medium

- **Status.** Implemented and deployed. Local tests cover routing and opt-out, and the browser denial check passed. Real-device opt-in passed after the Cloud Run runtime received Firebase Cloud Messaging permission. Background delivery, click-through and multi-device unsubscribe remain open.
- **Scope.** Add explicit opt-in, match deep links, mute preferences and device-level subscription management. Keep in-app notifications available across permission states.
- **Decisions.** Firebase Cloud Messaging with a dedicated service worker, generic notification text and per-browser opt-in. Keep in-app match updates as the fallback. Supported browser and installed-PWA delivery remain subject to acceptance.
- **Completion gate.** Verify delivery and deduplication, unsubscribe, multi-device routing and graceful handling of denied or revoked permissions in production.

## 2. Expand two-player multiplayer — Medium

- **Status.** Reversi is live. Production guest play passed on mobile-sized browsers, and a full API match verified forced pass, scoring and rematch. Signed-in recovery across browsers remains open.
- **Scope.** Reuse server authority, invites, match lists, lifecycle, reconnect and notifications. For this phase, limit all variants to two players. Consider Mancala, Ultimate Tic-Tac-Toe, Checkers, Chess and Chinese Checkers next. Backgammon, Farkle and Yahtzee need server-owned randomness and turn sequencing.
- **Completion gate.** Verify signed-in Reversi recovery across browsers. Then choose the next game and apply the same production acceptance checks.

## 3. Hangman and Rock, Paper, Scissors — Medium

- **Status.** Planned ahead of multiplayer tables. Solo modes can ship independently of online play.
- **Hangman.** Solo play uses computer-selected words. In online one-on-one play, one player sets the word and the other guesses. The server keeps the answer hidden from the guesser until the round ends.
- **Rock, Paper, Scissors.** Play against the computer or an online opponent. The server locks each submitted choice and reveals both only after both players lock in.
- **Completion gate.** Verify both solo modes and online guest play with optional sign-in. Confirm that reconnects and concurrent submissions preserve private choices and the correct round result.

## 4. Private game state and multiplayer tables — Medium

- **Status.** Planned after Phase 3 verifies private state in two-player games.
- **Scope.** Start with Uno for variable seats and private hands, then Spades for partnerships. Decide table seating, disconnect behavior and bots. Consider two-human-plus-bots after full-human play works. Battleship, Dominoes, Go Fish, Hearts, Euchre, Gin Rummy, Tonk, Cribbage and Blackjack can reuse the resulting capabilities.
- **Completion gate.** Validate server-owned hidden state, seat-specific views, concurrent actions and the first full live table workflow before expanding.

## 5. Searchable game tags — Low

- **Status.** Planned. Revisit priority if title-only search leaves common searches unanswered.
- **Scope.** Add curated catalog tags such as trick-taking, word, strategy and two-player. Include tags in the existing search. Consider visible tag filters if usage justifies them.
- **Completion gate.** Verify tag searches find relevant games and partial and fuzzy title searches still work, including games without tags.

## 6. Asynchronous challenges — Low

- **Status.** Considered.
- **Scope.** Shared puzzles for Sudoku, Sum Logic and Wordle, shared deals for Solitaire, Spider Solitaire and FreeCell, and same-seed Snake challenges. Decide hints, attempts, scoring and retention.
- **Completion gate.** Prove the first versioned challenge reproduces across devices, supports independent resume and shows only intended results.

## 7. Public multiplayer and optional enhancements — Low

- **Status.** Considered as demand supports them.
- **Scope.** Public matchmaking, rankings, chat, email notifications and real-time Snake. Also consider a versioned shared screensaver and occasional decorative lobby pixel art.
- **Completion gate.** Review abuse controls, moderation, fairness and cost before public features. Preserve reduced-motion behavior and legibility for lobby polish.

## Continuous work

- **Production monitoring.** Baseline request volume, error rates, latency and cost. Measure cold starts separately. Initial working targets are under one second at p95 for foreground opponent updates and under two seconds for reconnect on a healthy connection.
- **Maintenance.** Address regressions, accessibility, security, offline and reconnect behavior, save conflicts, Spades layout and rules, and the lobby screensaver. Preserve optional accounts and browser-bound guest identities.
- **Lifecycle refinements.** Use real usage to revisit history disclosure, archive recovery, inactivity and retention, quotas, notification badges, and invitation or rematch semantics. Adopt explicit result and rematch metadata as new games require it.
