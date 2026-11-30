# Becho 4.0.7 — Premium marketplace redesign

This project is rebuilt from the supplied `becho-v4.0.5.zip` source and retains the existing Expo Router / React Native / Supabase architecture. This is a full-project source package, not a patch overlay.

## Visual direction

The previous build contained a `UnifiedListingCard` component that was never imported by any screen. It therefore did not change the visible listing cards. This version replaces that unused component path with `PremiumListingCard`, which is actively rendered by Explore and My Listings.

The visual system is intentionally restrained and product-led:
- Obsidian Sage, Slate Blue, Graphite Plum and Porcelain theme palettes.
- Dark neutral surfaces, lower-contrast borders, a muted accent, tighter radii and more deliberate typography.
- Shared premium listing cards on Explore and seller listing management, so the same listing component is now actually used by both screens.
- Consistent app wordmark, quick actions and desktop navigation hierarchy.
- Seller account summary and persistent sign-out action in the desktop sidebar.
- More consistent form, activity, chat, profile and listing-detail surfaces.
- Subtle listing entrance motion and animated scroll-to-top visibility; no decorative bouncing or toy-like effects.

## Functionality included

- Buy/sell only. Existing v4.0.5 sell-only database controls are retained.
- Camera remains a full-screen native CameraView; multi-shot capture, remove and Done are retained.
- Keyboard-aware modal and form layouts are retained.
- Explore and My Activity use 30-row pagination with on-scroll loading. Search and filter logic remain in place.
- My Activity uses a wrapped section grid instead of a horizontally scrolling category strip.
- Popular, Recommended and Recently Sold open their own collection modal surfaces with independent 30-row cursors; loading more in one collection does not advance the Explore feed or another collection.
- Inactive listings do not render a disabled Chat action.
- Home listing cards expose contextual Message, Make offer, Manage, Like, Save and Share actions where permitted. Make offer opens the offer composer directly.
- Manage opens My Activity directly on My Listings.
- Scroll-to-top controls appear after scrolling down and animate away near the top.
- Sign out remains available in Profile and the mobile drawer, and is pinned to the desktop sidebar footer.
- No keyboard shortcut handlers, labels or settings are included.
- No in-app views/likes privacy notice has been added.

## Project version

- App/package version: `4.0.7`
- Android versionCode: `8`
- Existing application ID and EAS project ID are preserved.
- Existing `.env` and EAS environment variables are not included. Keep your current credentials outside this archive.

## Install and validate

1. Back up your current project and database.
2. Extract this archive into a new folder.
3. Copy your existing `.env` file and keep your EAS preview/production variables unchanged.
4. Confirm the preview and production Supabase URLs are correct before any database action.
5. Run:

```bash
npm ci
npx expo install --check
npx tsc --noEmit
npm run lint
```

6. Build and test the preview variant before production:

```bash
eas build --profile preview --platform android
```

A new native build is required for the camera plugin and Android keyboard-window configuration. A JavaScript reload alone is not enough to validate native camera permission and preview behaviour.

## Supabase migration

The included migration is:

`supabase/migrations/20261130000002_listing_activity_owner_access.sql`

It adds pagination indexes and replaces the listing activity details RPC so individual view/like identities are returned only to the listing owner or a platform owner. It does not change listing rows or offer rows.

**Do not apply it twice.** Check the Supabase migration history first. If it was already applied during v4.0.6 testing, no database change is needed for this UI release. If it was not applied, back up the database and apply it to the correct preview project first. Confirm the target Supabase project before using the SQL Editor.

## Verification status

- All 52 TypeScript/TSX source files passed the available TypeScript transpile/parser check with zero syntax diagnostics.
- `app.json`, `package.json` and `package-lock.json` passed JSON parsing.
- Local relative imports were checked; the only unresolved paths are the expected CSS imports (`global.css` and the web icon CSS module).
- A full `npm ci` did not finish within the available environment window. Therefore a complete TypeScript type-check, ESLint run, Expo web build, EAS Android build, iOS build and physical-device test have **not** been completed here.
- The Supabase migration has not been executed against your database.

Do not replace production until the preview build passes the acceptance checks below.

## Acceptance checklist

- [ ] Explore uses the new shared card in grid and list layouts.
- [ ] Popular, Recommended and Recently Sold open and close independently.
- [ ] Message opens the correct conversation for an active listing.
- [ ] Make offer opens the offer composer immediately for an eligible active listing.
- [ ] Manage opens My Activity on My Listings.
- [ ] Saved, Offers, Buying, Selling, My Listings and Archived keep their own records when switching sections.
- [ ] More than 30 records load as the user scrolls; repeat with a large account dataset.
- [ ] My Activity category/section controls fit without horizontal scrolling.
- [ ] Inactive listings show no disabled Chat block.
- [ ] Camera opens a live preview; take three photos, remove one, tap Done, and verify only the remaining photos appear.
- [ ] Keyboard does not cover actions in Filters, Create, Chat and Make an Offer.
- [ ] Scroll-to-top appears after scrolling and hides after returning to the top.
- [ ] Desktop sidebar sign-out, mobile drawer sign-out and Profile sign-out work.
- [ ] No views/likes notice or keyboard shortcut UI appears.
- [ ] Test dark and light themes, narrow phones, tablets and desktop browser widths.
