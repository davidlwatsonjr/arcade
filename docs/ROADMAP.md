# Arcade — Unified Product Roadmap

Updated December 12, 2026. Priorities below are a proposed working order. The two-game multiplayer release is the current focus.

## Now — Verify multiplayer in production

- Finish two-device browser acceptance for Tic-Tac-Toe and Connect Four. From two fresh browser profiles or phones, use Play a friend, join by link, exchange moves, finish and rematch. Repeat with a signed-in host and a guest. Confirm refresh and reconnect restore the correct seat and that two simultaneous matches coexist with a solo save.
- Confirm that mobile and keyboard players can identify whose turn it is and reach the invite controls. Measure foreground move delivery and reconnect separately from Cloud Run cold starts. Use the earlier targets as starting points, with p95 under one second for a foreground opponent update and two seconds to restore the board after reconnect on a healthy connection.
- Review match access, invite reuse, concurrent joins, retries and stale moves before expanding. Record results and any open issues in the handoff.

## Shipped — Resume matches from the lobby

- Multiplayer matches lists both supported games under Your turn, Waiting and Finished. The list refreshes while open and visible. A match link opens its game directly. Solo In Progress remains separate.

## Next — Harden match lifecycle and recovery
- Verify the existing 48-hour invite expiry and host cancellation, then define match inactivity and cleanup, guest recovery expectations, and service limits. Keep Google sign-in optional and guest identity separate from profile and cloud saves. Preserve the in-game Play a friend entry and one nickname per browser.
- Keep a parallel maintenance lane for mobile and keyboard regressions, offline/reconnect behavior, save conflict handling, Spades layout and rules, and the lobby screensaver. Prioritize confirmed regressions ahead of new features.

## Next — Add email magic-link sign-in

Add optional email magic-link sign-in after the current signed-in recovery and reconnect checks. Prioritize it before expanding multiplayer to Reversi. Keep Google sign-in available and keep accounts optional for solo and invite-based multiplayer.

- Use the existing Firebase Authentication project and Profile entry point. Offer “Email me a sign-in link” alongside Google. Once signed in, use the existing Firebase UID and ID-token flow for cloud saves, preferences and account-owned matches. Guest matches stay tied to the browser unless a separate migration is designed.
- Use Firebase’s web email-link flow with a dedicated HTTPS completion route served by GitHub Pages and an authorized Arcade domain. Enable Email/Password and passwordless Email link in Firebase as required by the provider. The Arcade UI should offer only the link flow for email. Confirm plan limits and delivery before rollout.
- On completion, use the locally remembered email where available and ask the player to re-enter it when opening the link on another browser or device. Keep the email out of the link URL, remove the action parameters after use, and handle invalid, expired or used links with a clear resend path. Check browser and installed-PWA behavior on mobile.
- Verify how existing Google users add email-link sign-in while retaining the same Firebase UID. Test provider linking and account conflicts in staging before rollout. Never merge saves or matches by email address alone. Verify a game saved on one device and an account-owned match can be resumed on another, including Google-to-email sign-in for a linked account.

[Firebase web email-link guide](https://firebase.google.com/docs/auth/web/email-link-auth) · [Firebase Auth limits](https://firebase.google.com/docs/auth/limits)

## Later — Expand one capability at a time

- Public-board games. Start with Reversi to exercise forced passes. Consider Mancala and Ultimate Tic-Tac-Toe next, then Checkers, Chess and Chinese Checkers. Backgammon, Farkle and Yahtzee add server-controlled randomness and turn sequences.
- Private state and group play. Use Uno to prove variable seats and private hands, then Spades for fixed partnerships. Consider explicit two-human-plus-bots tables after full-human play works. Battleship, Dominoes, Go Fish, Hearts, Euchre, Gin Rummy, Tonk, Cribbage and Blackjack reuse pieces of that work. Keep hidden cards, fleets and rolls under server control with seat-specific views.
- Asynchronous challenges. Consider shared puzzles for Sudoku, Sum Logic and Wordle, shared deals for Solitaire, Spider Solitaire and FreeCell, and a same-seed score challenge for Snake.
- Revisit public matchmaking, rankings, chat, notifications and real-time Snake only if use of private matches supports the added scope. Consider a shared screensaver implementation separately if multiple sites need coordinated updates and a versioned dependency is justified.

## Working agreement

Keep this roadmap current when priorities or release gates change. Keep the handoff current when shipping, changing configuration, or learning something from a live check. Record the release or test evidence along with the next concrete action. The earlier multiplayer implementation plan in the project archive retains the detailed per-game matrix and original architecture proposals. The [project handoff](https://github.com/davidlwatsonjr/arcade/blob/main/docs/HANDOFF.md) records the implementation and current production evidence.
