import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { AppText as Text, AppTextInput as TextInput } from '../../components/app-text';
import { ScrollToTopButton } from '../../components/scroll-to-top-button';
import { ListingInsightsModal } from '../../components/listing-insights-modal';
import { PremiumListingCard } from '../../components/premium-listing-card';
import { useAuth } from '../../lib/auth-context';
import { useAppPreferences, type TranslationKey } from '../../lib/app-preferences';
import { Listing, formatListingPrice, formatTimeAgo } from '../../lib/listings';
import { getListingMetrics } from '../../lib/marketplace';
import { supabase } from '../../lib/supabase';
import { usePlatformSettings } from '../../lib/platform-settings';
import { BECHO_COLORS } from '../../lib/theme';
import type { ListingMetrics } from '../../lib/marketplace';

type ActivityTab = 'saved' | 'offers' | 'buying' | 'selling' | 'listings' | 'archived';

interface DealRecord {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  amount: number;
  status: 'in_progress' | 'completed' | 'cancelled';
  created_at: string;
  listing: Listing | null;
}

interface SavedRecord {
  listing_id: string;
  created_at: string;
  listing: Listing | null;
}

interface OfferRecord {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  amount: number;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  created_at: string;
  listing: Listing | null;
}

interface ActivityEntry {
  key: string;
  listing: Listing;
  detail: string;
  action: 'unsave' | 'complete' | 'none' | 'resell' | 'respond' | 'cancel-offer' | 'review';
  dealId?: string;
  offerId?: string;
}

const PAGE_SIZE = 30;

const TABS: { key: ActivityTab; translationKey: TranslationKey; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'saved', translationKey: 'saved', icon: 'bookmark-outline' },
  { key: 'offers', translationKey: 'offers', icon: 'pricetag-outline' },
  { key: 'buying', translationKey: 'buying', icon: 'cart-outline' },
  { key: 'selling', translationKey: 'selling', icon: 'cash-outline' },
  { key: 'listings', translationKey: 'myListings', icon: 'cube-outline' },
  { key: 'archived', translationKey: 'archivedListings', icon: 'archive-outline' },
];

function ListingManagementCard({
  listing,
  metrics,
  onRelist,
  onOpenInsights,
}: {
  listing: Listing;
  metrics?: ListingMetrics;
  onRelist?: () => void;
  onOpenInsights?: () => void;
}) {
  const router = useRouter();
  return (
    <PremiumListingCard
      listing={listing}
      metrics={metrics}
      layout="list"
      isOwner
      showMetrics
      onPress={() => router.push(`/listing/${listing.id}`)}
      onInsights={onOpenInsights}
      onRelist={onRelist}
    />
  );
}

export default function OrdersScreen() {
  const router = useRouter();
  const routeParams = useLocalSearchParams<{ tab?: string }>();
  const { width } = useWindowDimensions();
  const tabWidth = width >= 1200 ? '16.6667%' : width >= 768 ? '25%' : '33.3333%';
  const { user } = useAuth();
  const { theme, t } = useAppPreferences();
  const { settings } = usePlatformSettings();
  const [insightsListing, setInsightsListing] = useState<Listing | null>(null);
  const [tab, setTab] = useState<ActivityTab>(() => TABS.some((item) => item.key === routeParams.tab) ? routeParams.tab as ActivityTab : 'saved');
  const [saved, setSaved] = useState<SavedRecord[]>([]);
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [deals, setDeals] = useState<DealRecord[]>([]);
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [listingMetrics, setListingMetrics] = useState<Map<string, ListingMetrics>>(new Map());
  const [listingSearch, setListingSearch] = useState('');
  const [debouncedListingSearch, setDebouncedListingSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [reviewedDealIds, setReviewedDealIds] = useState<string[]>([]);
  const [reviewingDeal, setReviewingDeal] = useState<DealRecord | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const listRef = useRef<FlatList<ActivityEntry>>(null);
  const pageRef = useRef(0);
  const requestInFlightRef = useRef(false);
  const requestSequenceRef = useRef(0);
  const appliedRouteTabRef = useRef<string | null>(null);
  const tabs = useMemo(
    () => TABS.map((item) => ({ ...item, label: t(item.translationKey) })),
    [t]
  );

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedListingSearch(listingSearch.trim()), 250);
    return () => clearTimeout(timer);
  }, [listingSearch]);

  useEffect(() => {
    const requestedTab = routeParams.tab;
    if (!requestedTab || !TABS.some((item) => item.key === requestedTab) || appliedRouteTabRef.current === requestedTab) return;
    appliedRouteTabRef.current = requestedTab;
    setTab(requestedTab as ActivityTab);
    setListingSearch('');
    setDebouncedListingSearch('');
    setShowScrollTop(false);
    pageRef.current = 0;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [routeParams.tab]);

  useEffect(() => {
    setShowScrollTop(false);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [tab, debouncedListingSearch]);

  const loadActivity = useCallback(async (refresh = false) => {
    if (!user) {
      requestSequenceRef.current += 1;
      requestInFlightRef.current = false;
      setSaved([]);
      setOffers([]);
      setDeals([]);
      setMyListings([]);
      setListingMetrics(new Map());
      setReviewedDealIds([]);
      setTotalCount(0);
      setHasMore(false);
      setLoading(false);
      return;
    }
    if (requestInFlightRef.current && !refresh) return;
    const requestId = ++requestSequenceRef.current;
    requestInFlightRef.current = true;
    const page = refresh ? 0 : pageRef.current;
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    if (refresh) setLoading(true);
    else setLoadingMore(true);
    setErrorMessage('');

    try {
      let rows: any[] = [];
      let rowCount: number | null = null;

      if (tab === 'saved') {
        const result = await supabase
          .from('saved_listings')
          .select('listing_id, created_at, listing:listing_id (id, seller_id, title, description, category, price, city, locality, latitude, longitude, images, status, created_at)', { count: 'exact' })
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .range(from, to);
        if (requestId !== requestSequenceRef.current) return;
        if (result.error) throw result.error;
        rows = result.data ?? [];
        rowCount = result.count;
        setSaved((current) => refresh ? rows as unknown as SavedRecord[] : [...current, ...rows as unknown as SavedRecord[]]);
      } else if (tab === 'offers') {
        const result = await supabase
          .from('offers')
          .select('id, listing_id, buyer_id, seller_id, amount, status, created_at, listing:listing_id (id, seller_id, title, description, category, price, city, locality, latitude, longitude, images, status, created_at)', { count: 'exact' })
          .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
          .order('created_at', { ascending: false })
          .range(from, to);
        if (requestId !== requestSequenceRef.current) return;
        if (result.error) throw result.error;
        rows = result.data ?? [];
        rowCount = result.count;
        setOffers((current) => refresh ? rows as unknown as OfferRecord[] : [...current, ...rows as unknown as OfferRecord[]]);
      } else if (tab === 'buying' || tab === 'selling') {
        let query = supabase
          .from('deals')
          .select('id, listing_id, buyer_id, seller_id, amount, status, created_at, listing:listing_id (id, seller_id, title, description, category, price, city, locality, latitude, longitude, images, status, created_at)', { count: 'exact' });
        query = tab === 'buying' ? query.eq('buyer_id', user.id) : query.eq('seller_id', user.id);
        const result = await query.order('created_at', { ascending: false }).range(from, to);
        if (requestId !== requestSequenceRef.current) return;
        if (result.error) throw result.error;
        rows = result.data ?? [];
        rowCount = result.count;
        setDeals((current) => refresh ? rows as unknown as DealRecord[] : [...current, ...rows as unknown as DealRecord[]]);
        const dealIds = rows.map((deal) => String(deal.id));
        if (tab === 'buying' && dealIds.length) {
          const reviewResult = await supabase
            .from('seller_reviews')
            .select('deal_id')
            .eq('reviewer_id', user.id)
            .in('deal_id', dealIds);
          if (requestId !== requestSequenceRef.current) return;
          if (reviewResult.error) throw reviewResult.error;
          const reviewed = (reviewResult.data ?? []).map((review) => review.deal_id);
          setReviewedDealIds((current) => refresh ? reviewed : Array.from(new Set([...current, ...reviewed])));
        } else if (refresh) {
          setReviewedDealIds([]);
        }
      } else {
        let query = supabase
          .from('listings')
          .select('id, seller_id, title, description, category, price, city, locality, latitude, longitude, images, status, created_at', { count: 'exact' })
          .eq('seller_id', user.id)
          .eq('listing_type', 'SELL');
        query = tab === 'listings' ? query.eq('status', 'ACTIVE') : query.neq('status', 'ACTIVE');
        const search = debouncedListingSearch.replace(/[(),]/g, ' ').replace(/\s+/g, ' ');
        if (search) {
          query = query.or(`title.ilike.%${search}%,category.ilike.%${search}%,city.ilike.%${search}%,locality.ilike.%${search}%`);
        }
        const result = await query.order('created_at', { ascending: false }).range(from, to);
        if (requestId !== requestSequenceRef.current) return;
        if (result.error) throw result.error;
        rows = result.data ?? [];
        rowCount = result.count;
        const listingRows = rows as unknown as Listing[];
        setMyListings((current) => refresh ? listingRows : [...current, ...listingRows]);
        if (listingRows.length) {
          try {
            const nextMetrics = await getListingMetrics(listingRows.map((listing) => listing.id));
            if (requestId !== requestSequenceRef.current) return;
            setListingMetrics((current) => new Map([...current, ...nextMetrics]));
          } catch (metricsError) {
            // Metrics are optional: listing management and pagination must still work.
            console.warn('[Becho] Listing metrics are temporarily unavailable:', metricsError);
          }
        }
      }

      const nextCount = rowCount ?? (from + rows.length);
      setTotalCount(nextCount);
      pageRef.current = page + 1;
      setHasMore(rows.length === PAGE_SIZE && (rowCount == null || from + rows.length < rowCount));
    } catch (loadError) {
      console.error('[Becho] Could not load buyer and seller activity:', loadError);
      if (requestId === requestSequenceRef.current) setErrorMessage('This section could not be loaded. Pull down to retry.');
    } finally {
      if (requestId === requestSequenceRef.current) {
        requestInFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
  }, [user, tab, debouncedListingSearch]);

  useFocusEffect(
    useCallback(() => {
      pageRef.current = 0;
      void loadActivity(true);
    }, [loadActivity])
  );

  const entries = useMemo<ActivityEntry[]>(() => {
    if (tab === 'saved') {
      return saved.flatMap((item) =>
        item.listing
          ? [{ key: item.listing_id, listing: item.listing, detail: `Saved ${formatTimeAgo(item.created_at)}`, action: 'unsave' }]
          : []
      );
    }
    if (tab === 'offers') {
      return offers.flatMap((offer) => {
        if (!offer.listing) return [];
        const isSeller = offer.seller_id === user?.id;
        const action: ActivityEntry['action'] =
          offer.status !== 'pending' ? 'none' : isSeller ? 'respond' : 'cancel-offer';
        return [{
          key: offer.id,
          listing: offer.listing,
          detail: `${isSeller ? 'Buyer offer' : 'Your offer'} · ₹${Number(offer.amount).toLocaleString('en-IN')} · ${offer.status}`,
          action,
          offerId: offer.id,
        }];
      });
    }
    if (tab === 'buying' || tab === 'selling') {
      return deals.flatMap((deal) => {
        const isCurrentSide = tab === 'buying' ? deal.buyer_id === user?.id : deal.seller_id === user?.id;
        if (!isCurrentSide || !deal.listing) return [];
        const action: ActivityEntry['action'] =
          deal.status === 'in_progress' && deal.seller_id === user?.id
            ? 'complete'
            : tab === 'buying' &&
                deal.status === 'completed' &&
                !reviewedDealIds.includes(deal.id)
              ? 'review'
              : 'none';
        return [{
          key: deal.id,
          listing: deal.listing,
          detail: `${deal.status.replace('_', ' ')} · ${formatListingPrice({ price: deal.amount })}`,
          action,
          dealId: deal.id,
        }];
      });
    }
    if (tab === 'listings') {
      return myListings
        .filter((listing) => listing.status === 'ACTIVE')
        .map((listing) => ({
          key: listing.id,
          listing,
          detail: `${listing.status} · ${formatTimeAgo(listing.created_at)}`,
          action: 'none',
        }));
    }
    return myListings
      .filter((listing) => listing.status !== 'ACTIVE')
      .map((listing) => ({
        key: listing.id,
        listing,
        detail: `${listing.status} · ${formatTimeAgo(listing.created_at)}`,
        action: 'resell',
      }));
  }, [tab, saved, offers, deals, myListings, reviewedDealIds, user?.id]);

  const visibleEntries = entries;

  const activeListingCount = totalCount;
  const loadedListingCount = myListings.length;

  const removeSaved = async (listingId: string) => {
    if (!user) return;
    setUpdatingId(listingId);
    try {
      const { error } = await supabase
        .from('saved_listings')
        .delete()
        .eq('user_id', user.id)
        .eq('listing_id', listingId);
      if (error) throw error;
      setSaved((current) => current.filter((item) => item.listing_id !== listingId));
    } catch (removeError) {
      console.error('[Becho] Could not remove saved listing:', removeError);
      setErrorMessage('Could not remove the saved listing. Please retry.');
    } finally {
      setUpdatingId('');
    }
  };

  const completeDeal = async (dealId: string) => {
    if (!user) return;
    setUpdatingId(dealId);
    try {
      const { error } = await supabase
        .from('deals')
        .update({ status: 'completed', updated_at: new Date().toISOString() })
        .eq('id', dealId)
        .eq('seller_id', user.id);
      if (error) throw error;
      await loadActivity(true);
    } catch (completeError) {
      console.error('[Becho] Could not complete deal:', completeError);
      setErrorMessage('Could not update this deal. Check your seller permissions and retry.');
    } finally {
      setUpdatingId('');
    }
  };

  const respondToOffer = async (offerId: string, status: 'accepted' | 'declined' | 'cancelled') => {
    if (!user) return;
    setUpdatingId(offerId);
    try {
      const { error } = await supabase
        .from('offers')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', offerId);
      if (error) throw error;
      await loadActivity(true);
    } catch (updateError) {
      console.error('[Becho] Could not update offer:', updateError);
      setErrorMessage('Could not update this offer. Check your permissions and retry.');
    } finally {
      setUpdatingId('');
    }
  };

  const resell = (listing: Listing) => {
    router.push({
      pathname: '/(tabs)/post',
      params: {
        title: listing.title,
        price: String(listing.price),
        category: listing.category,
      },
    });
  };

  const submitReview = async () => {
    if (!user || !reviewingDeal || submittingReview) return;
    setSubmittingReview(true);
    try {
      const { error } = await supabase.from('seller_reviews').insert({
        deal_id: reviewingDeal.id,
        reviewer_id: user.id,
        seller_id: reviewingDeal.seller_id,
        rating: reviewRating,
        comment: reviewComment.trim() || null,
      });
      if (error) throw error;
      setReviewedDealIds((current) => [...current, reviewingDeal.id]);
      setReviewingDeal(null);
      setReviewComment('');
    } catch (reviewError) {
      console.error('[Becho] Could not submit seller review:', reviewError);
      setErrorMessage('Your review could not be saved. Check your connection and try again.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (!user) {
    return (
      <View
        className="flex-1 items-center justify-center px-8"
        style={{ backgroundColor: theme.background }}
      >
        <Ionicons name="albums-outline" size={40} color={BECHO_COLORS.textMuted} />
        <Text className="mt-4 text-lg font-bold text-white">{t('myActivity')}</Text>
        <Text className="mt-2 text-center text-sm text-gray-400">
          {t('activitySummary')}
        </Text>
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/profile')}
          className="mt-5 rounded-xl px-5 py-3"
          style={{ backgroundColor: theme.primary }}
        >
          <Text className="font-bold text-[#0B1713]">{t('signIn')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View className="flex-1" style={{ backgroundColor: theme.background }}>
      <View className="px-4 pb-4 pt-4">
        <View className="flex-row items-center justify-between">
          <View className="flex-1 pr-3">
            <Text className="text-2xl font-extrabold text-white">
              {tab === 'listings'
                ? t('myListings')
                : tab === 'archived'
                  ? t('archivedListings')
                  : t('myActivity')}
            </Text>
            <Text className="mt-1 text-sm text-gray-400">
              {tab === 'listings'
                ? t('manageActivePosts')
                : tab === 'archived'
                  ? t('reviewArchivedPosts')
                  : t('activitySummary')}
            </Text>
          </View>
        </View>
      </View>
      <View className="flex-row flex-wrap px-3 pb-2">
        {tabs.map((item) => {
          const active = tab === item.key;
          return (
            <View key={item.key} style={{ width: tabWidth, paddingHorizontal: 4, paddingBottom: 8 }}>
              <TouchableOpacity
                onPress={() => {
                  if (tab === item.key) return;
                  setTab(item.key);
                  setListingSearch('');
                  setDebouncedListingSearch('');
                  setShowScrollTop(false);
                  pageRef.current = 0;
                  listRef.current?.scrollToOffset({ offset: 0, animated: true });
                }}
                className="min-h-11 flex-row items-center justify-center rounded-lg border px-2 py-2"
                style={{ backgroundColor: active ? `${theme.primary}18` : theme.surface, borderColor: active ? theme.primary : theme.border }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Ionicons name={item.icon} size={13} color={active ? theme.primary : theme.muted} />
                <Text className="ml-1.5 text-[10px] font-bold" style={{ color: active ? theme.primary : theme.muted }} numberOfLines={1}>{item.label}</Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </View>
      {tab !== 'listings' && tab !== 'archived' ? (
        <View className="flex-row px-4 pb-3" style={{ gap: 8 }}>
          <View style={{ flex: 1, padding: 12, borderRadius: 9, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }}>
            <Text style={{ color: theme.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>In this section</Text>
            <Text style={{ color: theme.text, fontSize: 21, fontWeight: '900', marginTop: 4 }}>{totalCount}</Text>
          </View>
          <View style={{ flex: 1, padding: 12, borderRadius: 9, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }}>
            <Text style={{ color: theme.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>Loaded</Text>
            <Text style={{ color: theme.text, fontSize: 21, fontWeight: '900', marginTop: 4 }}>{visibleEntries.length}</Text>
          </View>
          <View style={{ flex: 1, padding: 12, borderRadius: 9, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }}>
            <Text style={{ color: theme.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>Status</Text>
            <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800', marginTop: 9 }}>{loadingMore ? 'Loading' : hasMore ? 'More available' : 'Up to date'}</Text>
          </View>
        </View>
      ) : null}
      {(tab === 'listings' || tab === 'archived') && (
        <View className="px-4 pb-3">
          <View className="mb-3 flex-row">
            {[
              { label: tab === 'archived' ? 'Archived listings' : 'Active listings', value: activeListingCount, icon: 'pricetag-outline' as const },
              { label: t('loadedInThisView'), value: loadedListingCount, icon: 'layers-outline' as const },
            ].map((stat, index) => (
              <View
                key={stat.label}
                className={`flex-1 rounded-xl border p-3 ${index === 0 ? 'mr-2' : ''}`}
                style={{ backgroundColor: theme.surface, borderColor: theme.border }}
              >
                <View className="flex-row items-center">
                  <Ionicons name={stat.icon} size={14} color={theme.primary} />
                  <Text className="ml-1.5 text-[10px] font-medium text-gray-400">{stat.label}</Text>
                </View>
                <Text className="mt-1 text-lg font-extrabold text-white">{stat.value}</Text>
              </View>
            ))}
          </View>
          <View
            className="flex-row items-center rounded-xl border px-3"
            style={{ backgroundColor: theme.surface, borderColor: theme.border }}
          >
            <Ionicons name="search-outline" size={18} color={BECHO_COLORS.textMuted} />
            <TextInput
              value={listingSearch}
              onChangeText={setListingSearch}
              placeholder={t('searchYourListings')}
              placeholderTextColor={BECHO_COLORS.textMuted}
              className="h-11 flex-1 px-3 text-sm text-white"
              accessibilityLabel={t('searchYourListings')}
            />
            {!!listingSearch && (
              <TouchableOpacity onPress={() => setListingSearch('')} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={18} color={BECHO_COLORS.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}
      {!!errorMessage && (
        <View className="mx-4 mb-3 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3">
          <Text className="text-xs text-amber-200">{errorMessage}</Text>
        </View>
      )}
      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={BECHO_COLORS.primary} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          automaticallyAdjustKeyboardInsets
          data={visibleEntries}
          keyExtractor={(item) => item.key}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, flexGrow: 1 }}
          onEndReached={() => { if (hasMore && !loadingMore) void loadActivity(false); }}
          onEndReachedThreshold={0.55}
          onScroll={(event) => setShowScrollTop(event.nativeEvent.contentOffset.y > 520)}
          scrollEventThrottle={16}
          ListFooterComponent={loadingMore ? <View className="py-5"><ActivityIndicator color={theme.primary} /></View> : hasMore && visibleEntries.length > 0 ? <Text className="py-4 text-center text-[11px] text-gray-500">Scroll to load more · {visibleEntries.length} of {totalCount}</Text> : null}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); void loadActivity(true); }}
              tintColor={BECHO_COLORS.primary}
            />
          }
          renderItem={({ item }) =>
            tab === 'listings' || tab === 'archived' ? (
              <ListingManagementCard
                listing={item.listing}
                metrics={listingMetrics.get(item.listing.id)}
                onOpenInsights={() => setInsightsListing(item.listing)}
                onRelist={item.action === 'resell' ? () => resell(item.listing) : undefined}
              />
            ) : (
            <View
              className="mb-3 flex-row overflow-hidden rounded-xl border"
              style={{ backgroundColor: theme.surface, borderColor: theme.border }}
            >
              <TouchableOpacity
                onPress={() => router.push(`/listing/${item.listing.id}`)}
                className="h-[112px] w-[112px] items-center justify-center"
                style={{ backgroundColor: theme.background }}
                accessibilityRole="button"
                accessibilityLabel={`View ${item.listing.title}`}
              >
                {item.listing.images?.[0] ? (
                  <Image
                    source={{ uri: item.listing.images[0] }}
                    className="h-full w-full"
                    resizeMode="cover"
                  />
                ) : (
                  <Ionicons name="image-outline" size={22} color={BECHO_COLORS.textMuted} />
                )}
              </TouchableOpacity>
              <View className="flex-1 flex-row items-center p-3">
                <TouchableOpacity
                  onPress={() => router.push(`/listing/${item.listing.id}`)}
                  className="flex-1"
                >
                  <Text className="text-[13px] font-bold text-white" numberOfLines={1}>{item.listing.title}</Text>
                  <Text className="mt-1 text-[15px] font-extrabold text-[#8DB6A7]">
                    {formatListingPrice(item.listing)}
                  </Text>
                  <Text className="mt-1 text-[10px] capitalize text-gray-500">{item.detail}</Text>
                </TouchableOpacity>
                {tab === 'saved' && item.listing.status === 'ACTIVE' && item.listing.seller_id !== user?.id && settings.chat_enabled && (
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/chat/[listingId]', params: { listingId: item.listing.id, sellerId: item.listing.seller_id, title: item.listing.title } })}
                    className="ml-2 h-9 w-9 items-center justify-center rounded-lg"
                    style={{ backgroundColor: `${theme.primary}18` }}
                    accessibilityRole="button"
                    accessibilityLabel={`Chat with seller about ${item.listing.title}`}
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={16} color={theme.primary} />
                  </TouchableOpacity>
                )}
                {tab === 'saved' && item.listing.status === 'ACTIVE' && item.listing.seller_id !== user?.id && settings.offers_enabled && (
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/listing/[id]', params: { id: item.listing.id, openOffer: '1' } })}
                    className="ml-2 h-9 w-9 items-center justify-center rounded-lg"
                    style={{ backgroundColor: `${theme.primary}18` }}
                    accessibilityRole="button"
                    accessibilityLabel={`Make an offer for ${item.listing.title}`}
                  >
                    <Ionicons name="pricetag-outline" size={16} color={theme.primary} />
                  </TouchableOpacity>
                )}
                {item.action === 'unsave' && (
                  <TouchableOpacity
                    onPress={() => void removeSaved(item.listing.id)}
                    disabled={updatingId === item.listing.id}
                    className="ml-2 h-9 w-9 items-center justify-center rounded-lg bg-[#18232D]"
                    accessibilityLabel="Remove saved listing"
                  >
                    {updatingId === item.listing.id ? (
                      <ActivityIndicator size="small" color={BECHO_COLORS.primary} />
                    ) : (
                      <Ionicons name="bookmark" size={16} color={BECHO_COLORS.primary} />
                    )}
                  </TouchableOpacity>
                )}
                {item.action === 'complete' && item.dealId && (
                  <TouchableOpacity
                    onPress={() => item.dealId && void completeDeal(item.dealId)}
                    disabled={updatingId === item.dealId}
                    className="ml-2 rounded-lg bg-[#7FA99A] px-3 py-2"
                  >
                    <Text className="text-[10px] font-bold text-[#0B1713]">
                      {updatingId === item.dealId ? 'Saving…' : 'Complete'}
                    </Text>
                  </TouchableOpacity>
                )}
                {item.action === 'resell' && (
                  <TouchableOpacity onPress={() => resell(item.listing)} className="ml-2 rounded-lg bg-[#18232D] px-3 py-2">
                    <Text className="text-xs font-semibold text-[#A7C8BC]">Relist</Text>
                  </TouchableOpacity>
                )}
                {item.action === 'review' && (
                  <TouchableOpacity
                    onPress={() => {
                      const deal = deals.find((candidate) => candidate.id === item.dealId);
                      if (deal) setReviewingDeal(deal);
                    }}
                    className="ml-2 rounded-lg bg-[#7FA99A] px-3 py-2"
                  >
                    <Text className="text-[10px] font-bold text-[#0B1713]">Rate seller</Text>
                  </TouchableOpacity>
                )}
                {item.action === 'respond' && item.offerId && (
                  <View className="ml-2 flex-row">
                    <TouchableOpacity
                      onPress={() => void respondToOffer(item.offerId!, 'declined')}
                      disabled={updatingId === item.offerId}
                      className="mr-2 rounded-lg bg-[#18232D] px-2.5 py-2"
                      accessibilityLabel="Decline offer"
                    >
                      <Ionicons name="close" size={16} color="#f87171" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void respondToOffer(item.offerId!, 'accepted')}
                      disabled={updatingId === item.offerId}
                      className="rounded-lg bg-[#7FA99A] px-2.5 py-2"
                      accessibilityLabel="Accept offer"
                    >
                      <Ionicons name="checkmark" size={16} color="#052e16" />
                    </TouchableOpacity>
                  </View>
                )}
                {item.action === 'cancel-offer' && item.offerId && (
                  <TouchableOpacity
                    onPress={() => void respondToOffer(item.offerId!, 'cancelled')}
                    disabled={updatingId === item.offerId}
                    className="ml-2 rounded-lg bg-[#18232D] px-3 py-2"
                  >
                    <Text className="text-[10px] font-semibold text-gray-300">{t('cancel')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
            )
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-8">
              <View
                className="h-16 w-16 items-center justify-center rounded-xl"
                style={{ backgroundColor: theme.surface }}
              >
                <Ionicons
                  name={tab === 'listings' ? 'pricetag-outline' : 'file-tray-outline'}
                  size={30}
                  color={theme.primary}
                />
              </View>
              <Text className="mt-4 text-base font-bold text-white">
                {tab === 'listings'
                  ? listingSearch.trim()
                    ? t('noMatchingListings')
                    : t('noActiveListings')
                  : tab === 'archived'
                    ? t('noArchivedListings')
                    : t('nothingHere')}
              </Text>
              <Text className="mt-1 text-center text-sm leading-5 text-gray-400">
                {tab === 'listings'
                  ? listingSearch.trim()
                    ? t('tryAnotherListingSearch')
                    : t('postToReachBuyers')
                  : tab === 'archived'
                    ? t('archivedEmpty')
                    : tab === 'saved'
                      ? t('saveListingsLater')
                      : t('activityWillAppear')}
              </Text>
              {tab === 'listings' && !listingSearch.trim() && (
                <TouchableOpacity
                  onPress={() => router.push('/(tabs)/post')}
                  className="mt-4 rounded-xl px-5 py-3"
                  style={{ backgroundColor: theme.primary }}
                >
                  <Text className="text-xs font-bold text-[#0B1713]">{t('createFirstListing')}</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}
      <ScrollToTopButton visible={showScrollTop} onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })} />
      <ListingInsightsModal
        visible={insightsListing !== null}
        onClose={() => setInsightsListing(null)}
        listingId={insightsListing?.id ?? ''}
        listingTitle={insightsListing?.title ?? ''}
        metrics={insightsListing ? listingMetrics.get(insightsListing.id) ?? null : null}
      />
      <Modal
        visible={reviewingDeal !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setReviewingDeal(null)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 items-center justify-center bg-black/70 px-5">
          <View className="w-full max-w-md rounded-3xl border border-[#27343D] bg-[#121B23] p-5">
            <Text className="text-lg font-bold text-white">How was the seller?</Text>
            <Text className="mt-1 text-sm text-gray-400">
              Share a rating for {reviewingDeal?.listing?.title || 'this completed deal'}.
            </Text>
            <View className="my-5 flex-row justify-center">
              {[1, 2, 3, 4, 5].map((rating) => (
                <TouchableOpacity
                  key={rating}
                  onPress={() => setReviewRating(rating)}
                  className="mx-1 p-1"
                  accessibilityLabel={`${rating} star${rating === 1 ? '' : 's'}`}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name={rating <= reviewRating ? 'star' : 'star-outline'}
                    size={30}
                    color={rating <= reviewRating ? '#fbbf24' : '#6b7280'}
                  />
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              value={reviewComment}
              onChangeText={setReviewComment}
              placeholder="Add a note (optional)"
              placeholderTextColor={BECHO_COLORS.textMuted}
              multiline
              maxLength={500}
              className="min-h-24 rounded-xl border border-[#27343D] bg-[#18232D] px-3 py-3 text-white"
              textAlignVertical="top"
            />
            <View className="mt-4 flex-row">
              <TouchableOpacity
                onPress={() => setReviewingDeal(null)}
                disabled={submittingReview}
                className="mr-2 flex-1 items-center rounded-xl bg-[#18232D] py-3"
              >
                <Text className="font-semibold text-gray-300">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void submitReview()}
                disabled={submittingReview}
                className="flex-1 items-center rounded-xl bg-[#7FA99A] py-3"
              >
                {submittingReview ? (
                  <ActivityIndicator size="small" color="#052e16" />
                ) : (
                  <Text className="font-bold text-[#0B1713]">Submit rating</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
