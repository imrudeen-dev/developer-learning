-- 1. Enforce strict Buy & Sell only (remove RENT)
UPDATE public.listings SET listing_type = 'SELL', rent_period = NULL, security_deposit = 0 WHERE listing_type = 'RENT';
UPDATE public.listings SET status = 'SOLD' WHERE status = 'RENTED';
DELETE FROM public.platform_feature_flags WHERE setting_key = 'rentals_enabled';

ALTER TABLE public.listings DROP CONSTRAINT IF EXISTS listings_listing_type_check;
ALTER TABLE public.listings ADD CONSTRAINT listings_listing_type_check CHECK (listing_type = 'SELL');

ALTER TABLE public.listings DROP CONSTRAINT IF EXISTS listings_rent_period_check;
ALTER TABLE public.listings ADD CONSTRAINT listings_rent_period_check CHECK (rent_period IS NULL);

ALTER TABLE public.listings DROP CONSTRAINT IF EXISTS listings_status_check;
ALTER TABLE public.listings ADD CONSTRAINT listings_status_check CHECK (status = ANY (ARRAY['ACTIVE'::text, 'SOLD'::text]));

-- 2. Super Admin User Moderation & Buyer/Seller Controls
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_blocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS blocked_reason text,
  ADD COLUMN IF NOT EXISTS blocked_at timestamptz,
  ADD COLUMN IF NOT EXISTS account_role text NOT NULL DEFAULT 'member';

-- Block suspended users from publishing, messaging, or submitting offers
CREATE OR REPLACE FUNCTION public.enforce_active_account() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_blocked = true) THEN
    RAISE EXCEPTION 'Your account has been suspended by an administrator';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_block_listings ON public.listings;
CREATE TRIGGER trg_profiles_block_listings BEFORE INSERT ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_active_account();

DROP TRIGGER IF EXISTS trg_profiles_block_messages ON public.messages;
CREATE TRIGGER trg_profiles_block_messages BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_active_account();

DROP TRIGGER IF EXISTS trg_profiles_block_offers ON public.offers;
CREATE TRIGGER trg_profiles_block_offers BEFORE INSERT ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.enforce_active_account();

-- Allow platform_owner to manage any profile, listing, or verification status
DROP POLICY IF EXISTS "Platform owner manages all profiles" ON public.profiles;
CREATE POLICY "Platform owner manages all profiles" ON public.profiles
  FOR ALL USING (coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'platform_owner', false));

DROP POLICY IF EXISTS "Platform owner manages all listings" ON public.listings;
CREATE POLICY "Platform owner manages all listings" ON public.listings
  FOR ALL USING (coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'platform_owner', false));

-- 3. Deep-Linked Telemetry RPC (Who, What, When, Where for Views & Favorites)
CREATE OR REPLACE FUNCTION public.get_listing_activity_details(p_listing_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_seller_id uuid;
  v_is_owner boolean;
  v_views jsonb;
  v_likes jsonb;
BEGIN
  SELECT seller_id INTO v_seller_id FROM public.listings WHERE id = p_listing_id;
  v_is_owner := (auth.uid() = v_seller_id) OR coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'platform_owner', false);

  SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_views
  FROM (
    SELECT
      v.viewer_id,
      coalesce(p.full_name, 'Verified Member') AS full_name,
      coalesce(p.city, 'Local Area') AS city,
      v.created_at AS viewed_at,
      v.view_date
    FROM public.listing_views v
    LEFT JOIN public.profiles p ON p.id = v.viewer_id
    WHERE v.listing_id = p_listing_id
    ORDER BY v.created_at DESC
    LIMIT 50
  ) t;

  SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_likes
  FROM (
    SELECT
      k.user_id,
      coalesce(p.full_name, 'Verified Member') AS full_name,
      coalesce(p.city, 'Local Area') AS city,
      k.created_at AS liked_at
    FROM public.listing_likes k
    LEFT JOIN public.profiles p ON p.id = k.user_id
    WHERE k.listing_id = p_listing_id
    ORDER BY k.created_at DESC
    LIMIT 50
  ) t;

  RETURN jsonb_build_object(
    'can_view_identities', v_is_owner,
    'views', v_views,
    'likes', v_likes
  );
END;
$$;