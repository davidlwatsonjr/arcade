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
