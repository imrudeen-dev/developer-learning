-- Becho v4.0.5 consolidated marketplace hardening.
-- Idempotent and additive. Run only after reviewing the target Supabase project.
BEGIN;

-- Keep the feature switch present and disabled. The app also filters to SELL.
INSERT INTO public.platform_feature_flags (setting_key, value)
VALUES ('rentals_enabled', 'false'::jsonb)
ON CONFLICT (setting_key) DO UPDATE SET value = EXCLUDED.value;

-- Legacy rental rows remain untouched and may still be managed by an admin.
-- New rows and conversions into RENT are blocked at the database boundary.
CREATE OR REPLACE FUNCTION public.enforce_becho_sell_only()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.listing_type IS DISTINCT FROM 'SELL' THEN
      RAISE EXCEPTION 'Becho supports buying and selling only';
    END IF;
  ELSIF NEW.listing_type IS DISTINCT FROM OLD.listing_type THEN
    RAISE EXCEPTION 'Listing type cannot be changed. Becho supports buying and selling only.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zz_becho_sell_only_listings ON public.listings;
CREATE TRIGGER zz_becho_sell_only_listings
BEFORE INSERT OR UPDATE OF listing_type ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.enforce_becho_sell_only();

-- Prevent offers against legacy rental rows, even if a client bypasses the UI.
CREATE OR REPLACE FUNCTION public.enforce_becho_sell_only_offers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_listing_type text;
BEGIN
  SELECT listing_type INTO v_listing_type
  FROM public.listings
  WHERE id = NEW.listing_id;

  IF v_listing_type IS DISTINCT FROM 'SELL' THEN
    RAISE EXCEPTION 'Offers are available only for sale listings';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zz_becho_sell_only_offers ON public.offers;
CREATE TRIGGER zz_becho_sell_only_offers
BEFORE INSERT OR UPDATE OF listing_id ON public.offers
FOR EACH ROW EXECUTE FUNCTION public.enforce_becho_sell_only_offers();

-- Seller-only identity disclosure for listing views and likes.
CREATE OR REPLACE FUNCTION public.get_listing_activity_details(p_listing_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_seller_id uuid;
  v_is_owner boolean;
  v_views jsonb;
  v_likes jsonb;
BEGIN
  SELECT seller_id INTO v_seller_id
  FROM public.listings
  WHERE id = p_listing_id;

  IF v_seller_id IS NULL THEN
    RETURN jsonb_build_object('can_view_identities', false, 'views', '[]'::jsonb, 'likes', '[]'::jsonb);
  END IF;

  v_is_owner := coalesce(auth.uid() = v_seller_id, false)
    OR coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'platform_owner', false);

  IF v_is_owner IS NOT TRUE THEN
    RETURN jsonb_build_object('can_view_identities', false, 'views', '[]'::jsonb, 'likes', '[]'::jsonb);
  END IF;

  SELECT coalesce(jsonb_agg(row_to_json(activity_row)), '[]'::jsonb)
  INTO v_views
  FROM (
    SELECT v.viewer_id,
      coalesce(nullif(btrim(p.full_name), ''), 'Becho member') AS full_name,
      coalesce(nullif(btrim(p.city), ''), 'Location not provided') AS city,
      v.created_at AS viewed_at,
      v.view_date
    FROM public.listing_views v
    LEFT JOIN public.profiles p ON p.id = v.viewer_id
    WHERE v.listing_id = p_listing_id
      AND v.viewer_id <> v_seller_id
    ORDER BY v.created_at DESC
    LIMIT 50
  ) AS activity_row;

  SELECT coalesce(jsonb_agg(row_to_json(activity_row)), '[]'::jsonb)
  INTO v_likes
  FROM (
    SELECT k.user_id,
      coalesce(nullif(btrim(p.full_name), ''), 'Becho member') AS full_name,
      coalesce(nullif(btrim(p.city), ''), 'Location not provided') AS city,
      k.created_at AS liked_at
    FROM public.listing_likes k
    LEFT JOIN public.profiles p ON p.id = k.user_id
    WHERE k.listing_id = p_listing_id
      AND k.user_id <> v_seller_id
    ORDER BY k.created_at DESC
    LIMIT 50
  ) AS activity_row;

  RETURN jsonb_build_object(
    'can_view_identities', true,
    'views', coalesce(v_views, '[]'::jsonb),
    'likes', coalesce(v_likes, '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_listing_activity_details(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_listing_activity_details(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_listing_activity_details(uuid) TO authenticated;

CREATE INDEX IF NOT EXISTS listing_views_listing_created_idx
  ON public.listing_views (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS listing_likes_listing_created_idx
  ON public.listing_likes (listing_id, created_at DESC);

COMMIT;
