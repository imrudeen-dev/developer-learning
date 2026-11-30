-- Pagination indexes for the 30-row activity and Explore feeds.
CREATE INDEX IF NOT EXISTS idx_listings_seller_status_created_at
  ON public.listings (seller_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_listings_sell_active_feed_created_at
  ON public.listings (created_at DESC)
  WHERE status = 'ACTIVE' AND listing_type = 'SELL';
CREATE INDEX IF NOT EXISTS idx_saved_listings_user_created_at
  ON public.saved_listings (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offers_buyer_created_at
  ON public.offers (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offers_seller_created_at
  ON public.offers (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deals_buyer_created_at
  ON public.deals (buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deals_seller_created_at
  ON public.deals (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_listing_views_listing_created_at
  ON public.listing_views (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_listing_likes_listing_created_at
  ON public.listing_likes (listing_id, created_at DESC);

-- Becho 4.0.7: expose individual listing activity only to the listing owner
-- or a platform owner. Counts remain available through the existing metrics RPC.

CREATE OR REPLACE FUNCTION public.get_listing_activity_details(p_listing_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_seller_id uuid;
  v_can_view boolean;
  v_views jsonb := '[]'::jsonb;
  v_likes jsonb := '[]'::jsonb;
BEGIN
  SELECT seller_id
    INTO v_seller_id
    FROM public.listings
   WHERE id = p_listing_id;

  IF v_seller_id IS NULL THEN
    RETURN jsonb_build_object(
      'can_view_identities', false,
      'views', '[]'::jsonb,
      'likes', '[]'::jsonb
    );
  END IF;

  v_can_view := auth.uid() = v_seller_id
    OR coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'platform_owner', false);

  -- Do not return names, profile cities, or timestamps to other signed-in users.
  IF NOT v_can_view THEN
    RETURN jsonb_build_object(
      'can_view_identities', false,
      'views', '[]'::jsonb,
      'likes', '[]'::jsonb
    );
  END IF;

  SELECT coalesce(jsonb_agg(row_to_json(activity_row)), '[]'::jsonb)
    INTO v_views
    FROM (
      SELECT
        v.viewer_id,
        coalesce(nullif(p.full_name, ''), 'Becho member') AS full_name,
        coalesce(nullif(p.city, ''), 'Local area') AS city,
        v.created_at AS viewed_at,
        v.view_date
      FROM public.listing_views AS v
      LEFT JOIN public.profiles AS p ON p.id = v.viewer_id
      WHERE v.listing_id = p_listing_id
      ORDER BY v.created_at DESC
      LIMIT 50
    ) AS activity_row;

  SELECT coalesce(jsonb_agg(row_to_json(activity_row)), '[]'::jsonb)
    INTO v_likes
    FROM (
      SELECT
        k.user_id,
        coalesce(nullif(p.full_name, ''), 'Becho member') AS full_name,
        coalesce(nullif(p.city, ''), 'Local area') AS city,
        k.created_at AS liked_at
      FROM public.listing_likes AS k
      LEFT JOIN public.profiles AS p ON p.id = k.user_id
      WHERE k.listing_id = p_listing_id
      ORDER BY k.created_at DESC
      LIMIT 50
    ) AS activity_row;

  RETURN jsonb_build_object(
    'can_view_identities', true,
    'views', v_views,
    'likes', v_likes
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_listing_activity_details(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_listing_activity_details(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_listing_activity_details(uuid) TO authenticated;
