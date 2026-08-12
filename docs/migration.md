# Legacy Firestore migration

The migration copies legacy top-level collections into a V2 household. It never updates or deletes the legacy `games`, `playSessions`, `tournaments`, or `feedback` documents.

## 1. Prepare

1. Deploy the V2 application far enough to create your Firebase Authentication account.
2. Record that account’s Firebase UID.
3. Export Firestore to a versioned Cloud Storage path.
4. Configure local Firebase Admin credentials in `.env.local` or Application Default Credentials.
5. Stop legacy writes during the final apply/cutover window.

## 2. Dry run

```bash
npm run migrate:legacy -- \
  --user-id=FIREBASE_UID \
  --household-name="My Household" \
  --owner-player-name="Existing player name"
```

The report prints collection counts and normalized names with multiple spelling/case variants. Review ambiguous identities before applying. If two different people share a name, resolve that in the source or extend the mapping before migration.

If the Firebase Authentication owner account has not been created yet, omit `--user-id` and `--owner-player-name` for the inventory-only dry run. Apply mode always requires a real Auth UID.

The default destination is the stable `legacy-FIREBASE_UID` household ID, which makes retries target the same documents. You can choose a different stable ID with `--household-id=YOUR_ID`; use that same value for every retry.

## 3. Apply

Only after confirming the backup:

```bash
npm run migrate:legacy -- \
  --apply \
  --backup-confirmed \
  --user-id=FIREBASE_UID \
  --household-name="My Household" \
  --owner-player-name="Existing player name"
```

The operation uses original game/session/tournament IDs and merge writes, so it can be resumed safely. It prints the new household ID and invite code when complete.

## 4. Verify before cutover

- Compare source and destination document counts.
- Compare total games, sessions, wins, and tournament counts in the UI.
- Inspect all reported name ambiguities.
- Confirm the owner’s historical sessions use their Firebase UID as `playerId`/`userId`.
- Test member/non-member access in a staging project.
- Keep legacy collections read-only and retained through the rollback window.

Only archive legacy collections after the new application has been verified and a second post-migration backup exists.

## V3 additive upgrade

The product-upgrade migration is separate from the legacy copy. It only backfills metadata defaults, normalized game names, tournament formats, and member-to-player links in existing household documents.

Dry run:

```bash
npm run migrate:v3
```

Apply after a current backup and index deployment:

```bash
npm run migrate:v3 -- --apply
```

Rerun the dry run after apply. It must report zero document updates. V3 never deletes a document and remains compatible with the V2 rollback build.
