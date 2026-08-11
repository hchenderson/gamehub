# Security and data model

## Trust boundary

Firebase Authentication issues a short-lived ID token in the browser. `/api/auth/session` verifies a recent token and exchanges it for an HTTP-only, secure, same-site session cookie. Every server data operation verifies that cookie and checks the active household membership before reading or writing.

The active household cookie is a preference, not proof of access. `requireHousehold()` loads the membership document on every server operation and rejects missing or unauthorized roles.

Firestore browser writes are denied. This ensures that shared Zod validation, reference checks, role checks, archive behavior, and transaction invariants cannot be bypassed with a direct SDK call. Firestore reads remain member-only so a future realtime UI can safely read household data.

## Roles

- `owner`: owns the household and can perform destructive/archive operations.
- `admin`: can manage data and rotate invite codes.
- `member`: can use ordinary household features.

Game and tournament archive operations currently require owner or admin. Completed tournament sessions are locked.
Members and admins can leave without deleting their historical player or session records. Owners can transfer the unique owner role, becoming an admin before they leave.

## Identity model

`users/{uid}` is the global account. Each household has a `players/{playerId}` record. When a player is linked to an account, its player ID and `linkedUserId` are the Firebase UID in every household. Guests receive a deterministic household-local ID based on their normalized name and can be linked later.

Sessions contain `playerId`, optional `userId`, score/winner data, and a display-name snapshot. This keeps historical displays stable while analytics aggregate by identity rather than spelling.

## Invariants

- Every product record lives below exactly one household.
- All referenced games, players, and tournaments must exist in that household.
- Archived records are retained but excluded from ordinary queries.
- Completed tournaments store final standings, champions, and included session IDs.
- Sessions belonging to completed tournaments cannot be edited or archived.
- Feedback is visible only to its author and is throttled server-side.
- Server timestamps are converted to ISO strings at the repository boundary.

## Operational controls

- Strict TypeScript, ESLint, unit tests, rules emulator tests, and production build run in CI.
- Structured request errors are emitted by `src/instrumentation.ts` for App Hosting logs.
- Dependabot tracks npm and GitHub Actions updates.
- Invite codes expire after 30 days and can be rotated by owners/admins.
- The migration tool is dry-run by default and refuses apply mode without explicit backup confirmation.

Before production launch, enable Firebase App Check where supported, configure log-based alerting/error reporting, review the App Hosting service account’s least-privilege IAM roles, and establish scheduled Firestore exports.
