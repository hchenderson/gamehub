# GameHub

GameHub is a household-scoped board-game platform for collections, resilient play logging, durable cross-household identity, private/personal analytics, game-night planning, notifications, suggestions, and match-based tournaments. One Firebase Authentication account can join multiple households. Every household sees only the games and activity recorded within it, while linked player records preserve a person’s identity across groups.

## Requirements

- Node.js 22
- A Firebase project with Authentication, Firestore, and App Hosting
- Java 21+ for Firestore rules tests
- Application Default Credentials for local trusted server access

## Local setup

1. Copy `.env.example` to `.env.local` and fill in the Firebase web configuration.
2. In Firebase Authentication, enable Email/Password and optionally Google sign-in. Mirror production's email-enumeration protection and 12-character password policy outside local emulator-only development.
3. Authenticate the local Admin SDK with `gcloud auth application-default login`, or fill in the three `FIREBASE_ADMIN_*` values.
4. Install dependencies with `npm ci`.
5. Start the application with `npm run dev`.

The browser uses Firebase only to authenticate. Product data is accessed through authenticated server operations using the Admin SDK. Firestore rules deny direct writes so callers cannot bypass validation or household authorization.

## Verification

```bash
npm run typecheck
npm run lint
npm test
npm run test:rules
npm run test:e2e
npm run build
```

`npm run test:rules` starts the local Firestore emulator and verifies household isolation and private feedback access. Install the Chromium test browser once with `npx playwright install chromium` before running the E2E smoke tests locally.

## Firebase deployment

Deploy rules and indexes before enabling V2 data paths in production:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

Configure the variables from `.env.example` in Firebase App Hosting. Firebase web configuration is public, but Admin private keys must never use a `NEXT_PUBLIC_` prefix or be committed. App Hosting should use its service account/Application Default Credentials rather than a stored private key.

## Data layout

```text
users/{userId}
  memberships/{householdId}

households/{householdId}
  members/{userId}
  games/{gameId}
  players/{playerId}
  playSessions/{sessionId}
  tournaments/{tournamentId}
  tournamentTemplates/{templateId}
  gameNights/{gameNightId}
  scoreTemplates/{templateId}
  liveScores/{liveGameId}
  activity/{activityId}

householdInvites/{inviteCode}
feedback/{feedbackId}
users/{userId}/notifications/{notificationId}
```

The mirrored membership record makes household switching efficient while `households/{id}/members/{uid}` remains the authorization source. Play sessions store stable `playerId` and `userId` links plus name/game snapshots so later renames or archives do not rewrite history.

See [the architecture and security notes](docs/security-and-data-model.md) and [the legacy migration runbook](docs/migration.md) before operating on production data.
See [production operations](docs/production-operations.md) for environment isolation, recurring backups, monitoring, scheduled reminders, release gates, and rollback.
