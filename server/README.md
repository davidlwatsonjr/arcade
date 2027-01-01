# Arcade API

The Arcade backend lives in this directory. It runs on Node.js 22 and provides authenticated cloud saves and guest or authenticated multiplayer. It uses Firebase Admin token verification and Firestore transactions.

Run its checks from the repository root.

```sh
npm --prefix server install
npm --prefix server run check
```

Tests use local fixtures. To run the real server, set FIREBASE_PROJECT_ID to the intended Firebase project and provide Application Default Credentials. For a database-independent local multiplayer API, run `node server/src/pilot/local.mjs` with Node.js 22.

## Cloud save size

Schema-v1 saves are JSON strings in a small envelope. The shared 900 KiB envelope limit in `src/save-limits.mjs` preserves full Spider/FreeCell/puzzle undo history while leaving headroom below Firestore's 1 MiB document and field limits. Arbitrary legacy values retain the 64 KiB limit. Authentication, optimistic revisions, account scoping and the on-disk format are unchanged. No existing save is migrated or truncated. Older clients cannot sync saves beyond their original 64 KiB client cap; update all active devices before continuing cross-device play.

## Deploy the dedicated API

The [API workflow](../.github/workflows/deploy-api.yml) checks server changes and deploys the server directory to Cloud Run in us-east1 in the davidlwatsonjr-arcade project. Configure these variables as GitHub Actions repository variables in the Arcade repository.

- GCP_WORKLOAD_IDENTITY_PROVIDER
- GCP_DEPLOY_SERVICE_ACCOUNT
- GCP_RUNTIME_SERVICE_ACCOUNT

Grant federation to the Arcade repository identity and configure Cloud Run source-deploy permissions, its build identity, and runtime Firestore access in the destination project. Configure the destination default Firestore database before the first deploy. The default API smoke check is `bash server/scripts/smoke-test.sh https://SERVICE_URL`. Follow it with a guest match creation, join, move, and reload against the destination before switching the frontend.

Run the API workflow from main for the initial deployment. Set the **repository** variable ARCADE_API_DEPLOY_ENABLED to true to deploy backend changes automatically on pushes to main after setup. The Pages workflow publishes the frontend dist directory separately.

The API deploy stamps the checked-out commit in ARCADE_BUILD_SHA. GET /v1/version returns only the public Git SHA, with no-store caching; unstamped local or legacy deployments return 503. Health and authentication contracts are unchanged. Deployment verification also requires the reconciled latest ready Cloud Run revision to serve all normal traffic and the service and configured public API URLs to report that SHA. Split traffic, mismatched identity and unsettled control-plane state fail verification. No deployment enable or privacy gate is changed.

## Pending invitation recovery

The Cloud Run runtime requires the dedicated Secret Manager secret `arcade-invitation-key`, version 1, mapped to `ARCADE_INVITE_KEY`. Create it once with 32 cryptographically random bytes encoded as 64 hex characters; do not use the repository, CI logs, or a profile to store the key.

```sh
PROJECT=davidlwatsonjr-arcade
KEY=arcade-invitation-key
RUNTIME=$(gcloud run services describe arcade-api --project="$PROJECT" --region=us-east1 --format='value(spec.template.spec.serviceAccountName)')
gcloud services enable secretmanager.googleapis.com --project="$PROJECT"
openssl rand -hex 32 | tr -d '\n' | gcloud secrets create "$KEY" --project="$PROJECT" --replication-policy=automatic --data-file=-
gcloud secrets add-iam-policy-binding "$KEY" --project="$PROJECT" --member="serviceAccount:$RUNTIME" --role=roles/secretmanager.secretAccessor
```

Run only if the secret does not already exist. Do not replace the existing version or grant project-wide secret access. The API workflow binds the pinned version; verify the API deployment before deploying the frontend. Plan a versioned-key migration before rotation so still-valid invitations remain recoverable. Surrounding whitespace (including a trailing newline) is stripped before strict 64-hex-character validation. A production pilot with a missing or invalid key fails startup rather than silently storing plaintext.

The private, no-store `POST /v1/pilot/matches/:id/invitation` requires the authenticated original creator, a pending single-seat match and the original 48-hour validity window. Tokens are encrypted with AES-256-GCM, random nonces, and match/creator-bound authenticated data; digests continue to authorize joins. The endpoint transactionally migrates matching legacy tokens supplied in the request body. For older hash-only matches with a lost token, explicit replacement invalidates the old link but preserves match ID and expiry. Encryption metadata is excluded from regular match views; accepted and cancelled matches drop ciphertext. Expired invites cannot be retrieved. Guest tokens remain local only.


An expired, unclaimed original invitation may be renewed by its host (guest or account) via the same private endpoint with `{renew:true,revision}`. The transaction checks current revision, host, pending state and expiry; it replaces the digest, preserves creation time and match ID, sets a fresh 48-hour `invitationExpires` and advances revision. The response contains the fresh token and sanitized match; signed-in links remain encrypted and guest links browser-local. Recovery is not renewal: it cannot recover an expired credential or rotate a valid invitation. Older documents without the new expiry field use the original creation-based window.

## Host-assisted guest seat re-invitation

Private two-player hosts may explicitly reserve the other seat only when occupied by a guest (or already reserved by that host). The no-store `POST /v1/pilot/matches/:id/reinvitation` with `{type:"issue",confirm:true,revision}` atomically removes the old guest credential, pauses gameplay, and returns the new single-use 48-hour link token and host view. `{type:"recover"}` recovers the current unexpired token for the same authorized host (account or browser guest); explicit issue rotates it with a fresh revision. Existing Secret Manager key encrypts the token with a separate match/host/seat binding. Regular views expose only pending seat/expiry, the authorization flag and last completed transfer seat/time, never credentials or private metadata. Claims use the existing join action; the replacement may join as guest or signed-in, but a signed-in seat cannot subsequently be replaced. Preserve board/turn/private state; original invite and superseded tokens cannot claim the reserved seat. Long polls revalidate authorization. Host identity is independent of seat order; ambiguous legacy rematches lack re-invitation permission. Local pilot can enable this endpoint with a disposable local `ARCADE_INVITE_KEY`; never use the production key.

## Add a two-player game

`src/pilot/games.mjs` is the one list of games with private matches. Creating, joining, rematches, re-invitation, push and Friends all read it. The six original games keep their own stored fields and rules. Every later game is one entry with `create`, `valid`, `play`, `toAct`, `outcome` and `view`, described in that file. `src/pilot/registry-match.mjs` does the rest.

- **Action.** Send `{type:"move",actionId,revision,target}`, where `target` is the game's own action. `valid()` must accept only the exact shape; `hasExactly()` in `src/pilot/action-shape.mjs` helps. Do not import from `games.mjs` in a game: it imports every game. A malformed action returns 400, a refused one 409.
- **Private state.** The whole state is one JSON string in `gameState`, which is never returned. Only what `view()` returns leaves the server, as `gameView` on a single match. Lists leave it out. Resigning also ends a match, so check `outcome(state)` and not only `ended` before revealing anything.
- **Random values.** Use only the `random` argument. Rules must not call `Math.random` or keep state outside what they return.
- **Turns.** `turn` is the seat that can act, or 0 for both, and `canAct` says so for the viewer. While both can act, a seat that has not acted yet is accepted from the revision where that began.
- **Rounds.** Keep the number in `state.round` and continue with `{kind:"next",round}`. A repeated request for a round that already went on returns the current match.
- **Client.** Once the API is live, add the title to `later` in `src/multiplayer/games.ts` and the board to `src/multiplayer/boards.tsx`. If the first seat always starts, add the game to `rematchNote` in `matchPresentation.ts`. Nothing else in shared client code changes. The board gets the view, seat, names, `canAct`, `submit`, the status text and `next`, and shows the last two itself: `next(reason)` gives the result action, with the reason in the result dialog. Show the status with `MatchMessage`, so each event is announced once; change `again` to announce the same text once more, such as a second refusal. `submit` ends when the action was accepted or refused; drop any unsent or refused steps then, and when `over` is true. `src/games/checkers/MatchBoard.tsx` is a complete example, including a turn of several steps that is sent as one action.
- **Order.** Deploy and verify the API before the client offers the game. An API without the game refuses joins, moves and rematches, changes nothing and returns no private state.

`test/fixtures/test-games.mjs` has small complete examples. `test/fixtures/match-api.mjs` runs the real API for server tests, and `browser-tests/fixtures/two-players.ts` does so for two browsers. Record one stored match of each released version of a game, as `test/fixtures/checkers-match.json`, and keep it loading. `test/fixtures/current-matches.json` holds matches stored before this list existed; do not record it again.

## Arcade display name (AR-022.1)

Authenticated `GET /v1/profile/display-name` returns only `{displayName,revision}` (revision zero for an unpersisted Google suggestion or neutral Player fallback). `PUT` accepts `{displayName,baseRevision}`, writes only the current verified UID's `arcadeSocialProfiles` document, and returns 409 on stale revision. The production verifier checks revocation; the endpoint rejects guest/anonymous identities. There is no lookup or discovery API, no provider-name mutation and no change to saved names in Matches.

The Cloud Run runtime service account needs `firebaseauth.users.get` in the Firebase project for the revocation check. Ordinary save sync does not verify this permission. For #59, check effective access on the running revision privately. An expired or revoked token returns 401. Recognized Admin permission and internal errors return 503 with `verification_unavailable`. The API logs only an allowlisted error code for these failures. Never share request headers, raw errors or account details. Keep revocation checks enabled.

Deploy the API before its client; older clients and bulk preference saves are unaffected. The change is additive with lazy creation and no migration. Roll back the client first if needed, then the API; retain the separate records for recovery or delete them only through an authorized account-data request. Include this collection in the existing verified privacy/deletion process. No production rollout until the gates in #59 and #39 pass.

New signed-in Match seats (create, join, guest-seat replacement) and new Rematches resolve the current Arcade display name from the verified account UID; the legacy client name field is ignored for accounts. Guest Nicknames and historical Match snapshots remain unchanged. New Rematches refresh both account names, with existing idempotent successor IDs.

## Friends (AR-022.3–.6)

`FRIENDS_ENABLED=true` turns on the routes below. Every call re-verifies the token with the revocation check and requires a current verified email; there is no guest access, no body carries a UID, and no response carries a UID or email. The only address accepted is the one typed in a request. The design and its privacy reasons are in [docs/FRIENDS-FOUNDATION.md](../docs/FRIENDS-FOUNDATION.md).

| Route | Body | Result |
| --- | --- | --- |
| `GET /v1/friends` | | Everything the Friends view shows |
| `PUT /v1/friends/preference` | `{discoverable,baseRevision}` | Saved choice; 409 when stale |
| `POST /v1/friends/requests` | `{id,email}` | Generic receipt after a fixed 1.5 s delay |
| `POST /v1/friends/requests/:id/cancel` | | `{ok:true}` for any id |
| `POST /v1/friends/actions` | `{type,id}`: accept, decline, remove, block, unblock | `{ok:true}` for any id |
| `POST /v1/friends/invitations` | `{id,friend,game}` | `{ok:true}`; 404 unless a current Friend |
| `POST /v1/friends/invitations/:id` | `{type}`: accept, decline, cancel | Accept returns `{matchId,game}` |

It uses the existing `ARCADE_INVITE_KEY` with a separate derived key, needs no composite index, and reuses the runtime account's `firebaseauth.users.get` permission. Logs contain only `{event:"friends",action}` counts, plus an error code when background work fails.

**Turn off or roll back.** Deploy with `FRIENDS_ENABLED` set to anything but `true` (edit `.github/workflows/deploy-api.yml`, or update the service's environment variable when it is urgent). Every Friends route then returns 404 and the client shows Friends as unavailable. Saves, link Invitations and Matches, including those started from a Direct match invitation, keep working. Reverting to an older API has the same effect. Stored records can stay; the feature resumes from them.

**Delete one account's Friends data.** Only for a verified request from the account owner:

1. Confirm the requester controls the account and find its UID in Firebase Authentication.
2. Run `FIREBASE_PROJECT_ID=<project> node server/scripts/delete-social-data.mjs <uid> --confirm` with authorized application-default credentials.
3. It removes the display name, discovery choice, requests, Friends, blocks and invitations, prints the counts, and leaves a marker holding only the UID and a timestamp. It is safe to run again. The account can no longer use Friends, and it disappears from other players' lists immediately.
4. Matches, saves and the sign-in account are separate. Handle them under the rest of the request. Never remove the marker.
