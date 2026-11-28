-- Aligns table/function permissions and feature flags with the intended (dev) setup.
-- Idempotent: safe to re-run. Run on PROD; dev already matches and needs nothing.
--
-- Why: the v3 baseline migration contains no REVOKE statements for tables. A brand-new Supabase
-- project grants ALL on new tables to anon and authenticated by default, so prod kept those wide
-- defaults. Most tables are still protected by row level security, but profiles is not:
-- the "Profiles are publicly readable" policy plus a table-wide SELECT grant let anyone with the
-- public key read profiles.phone. Dev restricts this with column-level grants; this file does the
-- same on prod.

begin;

-- 1) profiles: the public may read only the non-sensitive columns. Phone is never readable directly.
revoke all on table public.profiles from anon, authenticated;
grant select (id, full_name, city, avatar_url) on public.profiles to anon;
grant select (id, full_name, city, avatar_url) on public.profiles to authenticated;
grant update (full_name, phone, city, avatar_url) on public.profiles to authenticated;
grant insert (id, full_name) on public.profiles to authenticated;

-- 2) push tokens: signed-in users only
revoke all on table public.device_push_tokens from anon, authenticated;
grant select, insert, update, delete on table public.device_push_tokens to authenticated;

-- 3) activity counts: read-only
revoke all on table public.listing_activity_counts from anon, authenticated;
grant select on table public.listing_activity_counts to anon, authenticated;

-- 4) two functions meant for signed-in users only
revoke all on function public.get_my_phone() from anon;
revoke all on function public.record_listing_view(uuid) from anon;

-- 5) feature flags, same values as dev (the baseline creates the table but inserts no rows)
insert into public.platform_feature_flags (setting_key, value) values
  ('maintenance_mode',         'false'::jsonb),
  ('allow_listings',           'true'::jsonb),
  ('chat_enabled',             'true'::jsonb),
  ('offers_enabled',           'true'::jsonb),
  ('rentals_enabled',          'true'::jsonb),
  ('require_verified_sellers', 'false'::jsonb)
on conflict (setting_key) do nothing;

commit;
