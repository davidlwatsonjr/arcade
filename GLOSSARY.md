# Arcade glossary

Canonical product language for the Arcade catalog, solo play, multiplayer and player statistics. Use these terms consistently in interface copy, requirements, documentation and tests.

## Catalog and play statistics

**Game**:
A playable title in Arcade, such as Chess or Uno; not an individual instance of play.

**Lobby**:
The main game selection screen, including **In Progress**, **New & Improved**, **Pinned** and **All Games** in default order. Customize the first three sections in Settings; All Games stays last.
_Avoid_: Home (when referring specifically to the game selection screen)

**New & Improved**:
A curated selection of recently added or meaningfully improved **Games**, shown newest first in the **Lobby** and navigation drawer.

**All Games**:
The complete catalog of **Games**, including pinned and in-progress titles; search and category filters can narrow the visible selection.

**Pinned**:
The player's chosen **Games** kept conveniently accessible in the **Lobby** and navigation drawer.
_Avoid_: Favorites, Pinned Games

**In Progress**:
A started, unfinished solo **Game** or an active or invitation-pending multiplayer **Match**. Untouched or finished solo rounds do not qualify, unless they belong to a longer game that has a score and no winner yet.

**Statistics**:
The player's aggregate **Launches** and **Time Played**, overall and per **Game**.
_Avoid_: Play statistics (as the name of this feature)

**Launches**:
The number of times a player opens a **Game**, including opening a saved game or match, but excluding page refreshes. Not a count of completed games, rounds, moves, or distinct matches.
_Avoid_: Most Played, play count, games played (when referring to openings)

**Time Played**:
The aggregate duration of active play across a player's sessions; excludes background, idle, paused, waiting and result-review time rather than measuring total time the page was open.
_Avoid_: Active Play Time, Play time, Time (when referring to this statistic)

## Game and match lifecycle

**Solo game**:
A locally playable instance of a **Game**, optionally against computer opponents, with one resumable **Save** per title.

**Save**:
Resumable solo game state, stored on the device and synced across devices for a signed-in player.

**Match**:
A specific online multiplayer instance of a **Game**, with its own participants and lifecycle. Multiple matches of the same title can coexist.

**Round**:
A complete unit of play within a game or match, distinct from the cumulative score or record. Use Hand when the game's rules describe that unit as a hand.

**Winning score**:
The points that end a solo **Game** of several **Rounds**, fixed by its rules or chosen in the **Game menu**. Once a round is over, the highest score at or above it wins the game.
_Avoid_: Match score, target score (in interface copy)

**Series**:
A solo Rock, Paper, Scissors game of best-of-3, 5 or 7 rounds, won by the first side to win more than half of them. Without a Series, rounds are independent.
_Avoid_: Match (for solo play)

**Invitation**:
A time-limited, single-use link for an intended participant to join a **Match** or claim a reserved seat.

**Game menu**:
The three-dot menu on a game screen, containing game-specific actions and settings, including multiplayer actions where supported.
_Avoid_: Match menu

**My matches**:
The player's online-match management and history view. The game-specific view lists matches for one title; the navigation drawer opens the all-game view.

**Rematch**:
A new **Match** following a completed one, distinct from resuming the existing match or starting another solo round.

**Guest**:
A player without a signed-in Arcade account; solo play, local saves and supported multiplayer remain available.

**Profile**:
The signed-in player's account and synchronized preferences, saves and statistics. Guest play is not itself a profile.

**Learning Mode**:
The optional, game-specific in-play guidance for solo play, separate from How to Play lessons and practice.

**Display name**:
The signed-in player's editable, non-unique Arcade name, separate from account identity, provider name and synchronized preferences. A Guest uses a separate Nickname.

**Friend**:
Another signed-in player with a mutually accepted relationship. A Friend is not a Match participant unless separately invited and accepted.

**Friends**:
The signed-in player's view of their Friends, Friend requests, Direct match invitations and blocked players, opened from the navigation drawer or **Profile**.

**Friend request**:
A directed request for mutual consent, separate from a link Invitation or Direct match invitation. The sender is never told whether it reached anyone.

**Direct match invitation**:
An account-addressed invitation to start a Match with a Friend; distinct from an existing share-link Invitation and a Friend request.
