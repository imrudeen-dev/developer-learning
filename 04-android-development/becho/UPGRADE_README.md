# Becho v4.0.5 — consolidated upgrade

This is a full-source upgrade based on the uploaded `becho-v4.0.5.zip` project. It intentionally contains **no keyboard shortcuts or keyboard-shortcut settings**.

## Included changes

- One reusable listing-card component is now used by Explore and My Listings/Archived Listings, with grid, list, and compact carousel layouts.
- Consistent rounded surfaces, spacing, status/verification labels, image fallbacks, price/location metadata, engagement counts, and press feedback animations.
- Listing performance details are connected to Explore and My Listings. Owners can inspect views and likes with profile name, profile city, and timestamp.
- Listing identity details are now protected in the database: only the listing owner or a platform owner can retrieve viewer/liker identities. Other users receive aggregate counts only.
- A privacy notice was added to Settings explaining what signed-in listing views/likes expose to the listing owner.
- Scroll-to-top controls are connected to Explore and Activity/My Listings.
- Desktop sidebar now includes a sign-out action; the mobile navigation drawer already had one.
- Buy/sell-only enforcement is applied to new listings and offers. Legacy rental rows are preserved instead of silently being converted into sale listings by the updated source migration.
- Activity query indexes were added for listing views and likes.
- App/package version metadata is aligned to 4.0.5; Android versionCode is 7.
- Duplicate Supabase migration version in the uploaded source was corrected by giving the profile-trigger migration its own version.

## Important data-safety note about rentals

The uploaded source contained an older `20261127000001_becho_v5_upgrade.sql` migration that converted every `RENT` row into `SELL`, cleared rental fields, and changed `RENTED` rows to `SOLD`. That is a destructive semantic conversion. This upgraded source removes those conversion statements and preserves any existing legacy rental rows. New rental listings and offers against legacy rentals are blocked. The app continues to show only `SELL` listings.

If the old, unmodified v5 migration has **already been applied to a database**, the previous conversion may already have changed those rows. This package cannot reconstruct the original rental details automatically. Restore from a pre-migration backup if you need those original records.

## Apply safely

1. Back up the current source folder and take a Supabase database backup/export.
2. Extract this ZIP and use the included `becho-v4.0.5-upgraded` folder as the project source. Keep your existing `.env`/EAS environment values; this ZIP deliberately does not contain credentials or local Supabase CLI state.
3. Confirm the Supabase project reference before running any database command. Preview and production must not be confused.
4. Review `supabase migration list`. The profile-trigger migration was renamed from a duplicate version (`20261127000001`) to `20261127000003`. The SQL is idempotent, but reconcile the migration history if your project has manually recorded or partially applied migrations.
5. Apply migrations to a staging project first. After confirming the target project and migration plan, run `supabase db push`.
6. Install and validate the app:

   ```bash
   npm ci
   npx expo install --check
   npx tsc --noEmit
   npm run lint
   npx expo start
   ```

7. Test sign-in, publish/edit sale listing, save/like, activity tabs, listing insights as owner and non-owner, chat, offer flow, image upload, light/dark themes, responsive web, Android, and iOS before production rollout.

## Supabase migration

The new consolidated hardening migration is:

`supabase/migrations/20261130000001_becho_v405_hardening.sql`

A standalone copy is supplied separately as `Becho_v4.0.5_Supabase_Migration.sql`.

The migration is not executed against your live Supabase database by this package. It must be applied to the correct project after backup and review.

## Validation status

- ZIP structure and source-file paths were checked.
- Changed TypeScript/TSX files were parsed with the globally available TypeScript compiler; no parser/syntax diagnostics were reported.
- A full dependency install, Expo type-check, lint, native/web build, and live Supabase SQL execution could not be completed in this environment because the npm registry dependency download did not complete and no database connection was used.
- Treat staging and device/browser verification as required before release.
