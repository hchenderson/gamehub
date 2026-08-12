# Production operations

## Environments

Production uses Firebase project `boardgame-hub-5jemd`. Staging must use a separate Firebase project, Authentication tenant, Firestore database, App Hosting backend, backup schedule, and secret set; do not point a staging build at production Firestore.

Bootstrap staging after its billed Firebase project has been approved:

```bash
firebase use --add
firebase deploy --only firestore:rules,firestore:indexes --project YOUR_STAGING_PROJECT
firebase apphosting:backends:create --project YOUR_STAGING_PROJECT
```

Populate the public Firebase values plus `FIREBASE_ADMIN_PROJECT_ID`, `GAMEHUB_JOB_SECRET`, and any optional integration secrets in that environment. Automatic production rollouts stay disabled; promote an already-verified commit intentionally.

If Developer Connect cannot mint a GitHub read token, the checked-in `firebase.json` mapping supports the documented local-source fallback: `firebase deploy --only apphosting:gamehub --project boardgame-hub-5jemd`. Deploy only from a clean, fully validated commit.

Production mounts `GAMEHUB_SERVER_ACTIONS_KEY` as `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` during build and runtime so every App Hosting instance uses the same action-encryption key.
The production backend uses the versioned `nodejs22` runtime with Automatic Base Image Updates enabled so platform security patches can roll out without an application rebuild.

## Backups and restore drills

Production uses Firestore managed daily backups with 30-day retention. Verify the schedule monthly:

```bash
gcloud firestore backups schedules list --database='(default)' --project=boardgame-hub-5jemd
gcloud firestore backups list --project=boardgame-hub-5jemd
```

Quarterly, restore the newest backup into a disposable, billed test project/database. Validate document counts and application smoke tests there, then delete the disposable environment. Never rehearse a restore over production.

The upgrade exports remain at `gs://boardgame-hub-5jemd-firestore-backups/pre-v2-2026-08-11T13-14-43-739Z`, `gs://boardgame-hub-5jemd-firestore-backups/pre-v3-2026-08-11T22-35-00Z`, `gs://boardgame-hub-5jemd-firestore-backups/pre-v4-2026-08-12T04-22-28Z`, and `gs://boardgame-hub-5jemd-firestore-backups/pre-v5-2026-08-12T13-46-44Z`. V3 through V5 add fields without deleting prior data.

## Authentication

Production permits Email/Password and Google sign-in. The App Hosting domain is an authorized OAuth redirect domain, email-enumeration protection is enabled, and new passwords require 12–128 characters with upper case, lower case, and a number. Password reset is available from the signed-out login screen. Account deletion, household archival, and ownership transfer require a sign-in less than 15 minutes old.

## Monitoring

- `/api/health` checks application-to-Firestore connectivity and returns HTTP 503 when degraded.
- App Hosting captures structured request errors from `src/instrumentation.ts`.
- Core Web Vitals are sampled into the private `analytics` collection.
- Rate-limit, analytics, and scheduler-marker documents carry an `expiresAt` value. Enable Firestore TTL on that field after approving automatic deletion; analytics and job markers are configured for 90-day retention.
- A five-minute multi-region HTTPS uptime check monitors `/api/health` with an alert below an 80% pass rate. A separate Cloud Run 5xx policy opens an incident on production server errors. Attach a verified notification channel in Cloud Monitoring so incidents page the on-call owner.
- Review App Hosting, Authentication, Firestore, and Cloud Scheduler error rates weekly.

## Scheduled work

`POST /api/jobs/reminders` sends idempotent 24-hour game-night reminders plus game-loan due and overdue notices. Cloud Scheduler calls it hourly with a Google-signed OIDC token from the dedicated `gamehub-scheduler` service account. `JOB_SECRET` is retained only as an emergency/manual-call fallback and should be rotated immediately if exposed.

In-app notifications work without additional services. Optional email requires Firebase’s Trigger Email extension and the `mail` collection. Optional push requires a Firebase Web Push certificate exposed at build time as `NEXT_PUBLIC_FIREBASE_VAPID_KEY`.

## BoardGameGeek

BoardGameGeek requires an approved application and bearer token. Store it only as `BGG_APPLICATION_TOKEN`; never expose it to the browser. The import endpoint is cached and limited to one request every five seconds per user. Public UI retains the required “Powered by BoardGameGeek” attribution.

## Release checklist

1. Take or verify a current backup.
2. Run the migration dry run for the release schema (currently V5) and review the exact document count and invalid-record report.
3. Deploy indexes and wait until every index is ready.
4. Apply the backfill and rerun it to confirm zero pending changes.
5. Run typecheck, lint, unit, rules, build, and Playwright checks.
6. Roll out the exact verified commit to staging and run authenticated smoke tests.
7. Roll out that commit to production, then verify auth, household isolation, mutations, `/api/health`, and logs.

## Rollback

Application rollback is an App Hosting rollout to the prior known-good commit. Rules should remain backward-compatible throughout the observation window. V3 through V5 migrations only add fields; no prior data is deleted, so rolling back application code does not require a data rollback.
