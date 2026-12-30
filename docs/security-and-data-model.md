# Security and data model

## Trust boundary

Firebase Authentication issues a short-lived ID token in the browser. `/api/auth/session` verifies a recent token and exchanges it for an HTTP-only, secure, same-site session cookie. Every server data operation verifies that cookie and checks the active household membership before reading or writing.

The active household cookie is a preference, not proof of access. `requireHousehold()` loads the membership document on every server operation and rejects missing or unauthorized roles.

Firestore browser writes are denied. This ensures that shared Zod validation, reference checks, role checks, archive behavior, and transaction invariants cannot be bypassed with a direct SDK call. Firestore reads remain member-only so a future realtime UI can safely read household data.

## Roles

- `owner`: owns the household and can perform destructive/archive operations.
- `admin`: can manage data and rotate invite codes.
- `member`: can use ordinary household features.

Household-game and tournament archive operations require an owner or admin. A personal-game owner may edit, share, or archive their own game. Completed tournament sessions are locked.
Members and admins can leave without deleting their historical player or session records. Owners can transfer the unique owner role, becoming an admin before they leave.

## Identity model

`users/{uid}` is the global account. Each household has a `players/{playerId}` record. When a player is linked to an account, its player ID and `linkedUserId` preserve the Firebase identity. Guests receive a deterministic household-local ID based on their normalized name and can be claimed later. Claiming and administrative merges rewrite historical references in resumable batches before archiving a duplicate. Household nicknames stay local while the global account remains stable.

Sessions contain `playerId`, optional `userId`, score/winner data, and a display-name snapshot. This keeps historical displays stable while analytics aggregate by identity rather than spelling.

Games remain household-scoped so every member can see what may be available for a group. `ownershipScope` determines the access policy: household games are usable by any household player, while personal games store the owning global `ownerUserId` and require that user’s linked household player in every new play. The server resolves linked identities from player records; matching a typed display name is not sufficient. This preserves one global account across households without exposing one household’s sessions or player profile to another.

Game loans use a household-local ledger. Checkout and return update the loan and game availability in one transaction, while returned loans remain immutable history. Household games can be lent by household administrators; personal games can also be lent and returned by their owner. Due and overdue reminders notify only responsible household users.

Play sessions support competitive or cooperative outcomes, per-player roles/factions, and optional round results. Updates require a reason and copy the complete previous session into `sessionRevisions` before mutation. The history is household-visible but server-write-only, so browser clients cannot erase or forge corrections.

The score tracker keeps reusable pads in `scoreTemplates` and games under way in `liveScores`. Both are read and written only by the server, so the Firestore rules deny them to browsers by default and they need no extra indexes. Any household member can score a game under way; changes from two phones are merged box by box. Finishing a game creates an ordinary play session with the same request ID, so retrying cannot log it twice. Finished and discarded pads are kept.

## Invariants

- Every product record lives below exactly one household.
- All referenced games, players, and tournaments must exist in that household.
- Archived records are retained but excluded from ordinary queries.
- Completed tournaments store final standings, champions, and included session IDs.
- Sessions belonging to completed tournaments cannot be edited or archived.
- Feedback is visible only to its author and is throttled server-side.
- Game-night votes, RSVP data, activity, and tournaments remain scoped to one household.
- Wishlist, loaned, unavailable, and archived games cannot be used for new plays. Personal games require their linked owner; bracket tournaments accept household games only.
- Personal-game nominations automatically keep the owner invited to a game night. Recommendations require that owner to RSVP yes, and declining requires an explicit impact acknowledgement.
- A game can have at most one active loan; its availability and active-loan pointer are changed atomically.
- Session corrections retain the prior record and the editor's stated reason in an append-only audit collection.
- Server actions re-authorize every mutation and rate-limit expensive or abuse-prone operations.
- Account deletion is blocked while the user owns a household and unlinks, rather than erases, shared history.
- Server timestamps are converted to ISO strings at the repository boundary.

## Operational controls

- Strict TypeScript, ESLint, unit tests, rules emulator tests, and production build run in CI.
- Structured request errors are emitted by `src/instrumentation.ts` for App Hosting logs.
- Dependabot tracks npm and GitHub Actions updates.
- Invite codes expire after 30 days and can be accepted, declined, revoked, or regenerated by the appropriate role.
- The migration tool is dry-run by default and refuses apply mode without explicit backup confirmation.

See `docs/production-operations.md` for backups, monitoring, staging isolation, scheduled jobs, restore drills, and release/rollback procedures.
