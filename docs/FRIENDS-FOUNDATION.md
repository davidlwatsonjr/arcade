# Friends and Direct match invitations — technical contract (AR-022)

Delivery trackers: #39 (parent), #61 Friends, #62 Direct match invitations, #63 notifications, #64 privacy and release. The API and operator procedures are in [server/README.md](../server/README.md); user-facing data practices are in the Privacy Policy.

## Identity and consent

- Every call verifies the Firebase token with the revocation check, then checks that the Auth account is enabled and that its verified email matches the token. Guests, anonymous and unverified accounts get 401.
- Nothing social happens until the player has saved a Display name and an explicit discovery choice. Discovery defaults to off. Opted-out players can still send requests.
- A request names one exact address. Auth resolves it on the server. The player never learns the result.
- Relationships belong to UIDs. An email change keeps them, and only the current verified address can be found.

## Data

All collections are server-only; client Firestore access is denied.

- `arcadeFriendPairs/{hash of both UIDs}`: status (none, pending, friends), the directed request, cooldown, each member's own block, and random opaque handles. One document per pair serializes crossing requests, accept, cancel and block.
- `arcadeFriendPreferences/{uid}`: discovery choice and revision.
- `arcadeFriendSenders/{uid}` and `receipts/{id}`: submission times, and one generic receipt per request. While delivery is unsettled, the receipt holds the sealed address.
- `arcadeFriendRecipients/{uid}`: times of requests actually received.
- `arcadeDirectInvitations/{id}`: pair, friendship handle, sender, recipient, Game, times and status.

Lists filter and sort one account's records in memory, so queries use only automatic single-field indexes. Limits bound how fast one account's records can grow. The view shows at most 200 Friends, requests or blocks and says when more exist.

## Limits and retention

| Rule | Value |
| --- | --- |
| Requests sent | 5 per day, 20 per 30 days (429, depends only on the sender) |
| Requests received | 10 per day, 50 per 30 days (silently not delivered) |
| Request lifetime | 30 days |
| Pair cooldown after decline, cancel, expiry or removal | 7 days |
| Direct match invitations | 48 hours; one pending per Friend and Game; 10 pending and 30 per day per sender |
| Sealed address | until delivery settles; otherwise erased after 24 hours by the next sweep |
| Closed or expired invitations | 7 more days |
| Sender receipts, also when cancelled or accepted | 7 days after the original 30-day expiry |
| Pairs without a Friend or block | 14 days (cooldown, then 7 days for retries) after they end or expire |
| Friends and blocks | until removed, unblocked or deleted on request |

Expired records are hidden immediately and removed in small batches while their owner uses Friends, about once a day. There is no scheduled job or TTL policy. The one exception is sealed addresses: every API instance sweeps them at start and hourly while it runs, so erasure does not depend on the sender returning, only on some API traffic. Records of a player who never returns stay hidden until an operator removes them on request.

## Request privacy

A sender must not learn whether an address has an account, is discoverable, declined or blocked.

- `POST /v1/friends/requests` first commits a generic receipt that depends only on the sender. Delivery then runs in the background. The response follows after a fixed 1.5-second delay and never waits for delivery, so its status, body and timing are the same for every address.
- Cancelling a delivered request does more work than cancelling one that went nowhere, so the cancel response is aligned to the same 1.5-second boundary.
- The receipt stays in the sender's list until the sender cancels it, it expires, or the recipient accepts. Acceptance is the one disclosure, because both then appear in each other's Friends. A decline or block changes nothing for the sender.
- Unknown, foreign and stale handles return the same result as a valid no-op.
- If the server stops before delivery settles, the sender's next visit to Friends retries it once the attempt is 60 seconds old. The address is sealed with AES-256-GCM under a key derived from `ARCADE_INVITE_KEY`, bound to the sender and receipt.
- Logs hold event counts and error codes only.

Known residual: a removed or blocked Friend can notice that the other player is no longer in their list. That is inherent in mutual Friends; the reason is not disclosed.

## Direct match invitations

- Sending and accepting each check, in the same transaction as the write, that the pair is currently Friends with no block, and that the friendship is the one the invitation was made under. Ending the friendship voids its invitations; a later friendship does not revive them.
- Accepting creates the Match through the same rules as a link join, with a Match ID derived from the invitation. Repeated or concurrent accepts therefore open one Match. It has server-resolved Display names and behaves like any other Match afterwards.
- A Game is supported when the shared server match rules can create it. There is no Friends list of Games.
- Link Invitations are separate and unchanged, and remain the path for guests.

## Notifications

A new request or invitation alerts the recipient's opted-in devices once, with a fixed link to Friends and no name, Game or identifier. The sender gets the normal "joined" Match update when an invitation is accepted. An invitation response waits up to 1.5 seconds for its alert, as Match moves do, because Cloud Run can pause work after a response. Failures never change a response.

## Deletion

`server/scripts/delete-social-data.mjs` writes a UID-only marker, which immediately fences reads, writes and in-flight deliveries and hides the account from others. It then removes the profile name, preference, pairs, invitations, receipts and ledgers in batches. Other players' generic receipts expire on their own schedule. Matches, saves and Auth are not touched.
