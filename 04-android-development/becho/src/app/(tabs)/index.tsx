import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  Switch,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text, AppTextInput as TextInput } from '../../components/app-text';
import { WithModalInsets } from '../../components/modal-insets';
import { ScrollToTopButton } from '../../components/scroll-to-top-button';
import { PremiumListingCard } from '../../components/premium-listing-card';
import { useAppPreferences, type TranslationKey } from '../../lib/app-preferences';
import { useAuth } from '../../lib/auth-context';
import { BECHO_CATEGORIES } from '../../lib/constants';
import { formatListingPrice, Listing } from '../../lib/listings';
import {
  getLikedListingIds,
  getListingMetrics,
  getSavedListingIds,
  ListingMetrics,
  setListingLiked,
  setListingSaved,
} from '../../lib/marketplace';
import { usePlatformSettings } from '../../lib/platform-settings';
import { supabase } from '../../lib/supabase';
import { BECHO_COLORS } from '../../lib/theme';
import { TourTarget } from '../../lib/tour-context';

type ListingSort = 'newest' | 'price_asc' | 'price_desc';
type ListingWithMetrics = Listing & { metrics?: ListingMetrics };

const CATEGORY_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Mobiles: 'phone-portrait-outline',
  Electronics: 'laptop-outline',
  Vehicles: 'car-sport-outline',
  Property: 'home-outline',
  Furniture: 'bed-outline',
  Bikes: 'bicycle-outline',
  Appliances: 'tv-outline',
  Fashion: 'shirt-outline',
  'Books & Sports': 'book-outline',
  'Tools & Gear': 'hammer-outline',
};
const CATEGORY_TRANSLATION_KEYS: Record<string, TranslationKey> = {
  Mobiles: 'categoryMobiles',
  Electronics: 'categoryElectronics',
  Vehicles: 'categoryVehicles',
  Property: 'categoryProperty',
  Furniture: 'categoryFurniture',
  Bikes: 'categoryBikes',
  Appliances: 'categoryAppliances',
  Fashion: 'categoryFashion',
  'Books & Sports': 'categoryBooksSports',
  'Tools & Gear': 'categoryToolsGear',
};

interface FeedAnnouncement {
  id: string;
  title: string;
  body: string;
  severity: 'info' | 'success' | 'warning' | 'urgent';
  ends_at: string | null;
}

export default function HomeScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { theme, t } = useAppPreferences();
  const insets = useSafeAreaInsets();
  const { settings, error: settingsError } = usePlatformSettings();
  const [listings, setListings] = useState<ListingWithMetrics[]>([]);
  const [soldListings, setSoldListings] = useState<Listing[]>([]);
  const [metrics, setMetrics] = useState<Map<string, ListingMetrics>>(new Map());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [featureMessage, setFeatureMessage] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<ListingSort>('newest');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [selectedCollection, setSelectedCollection] = useState<'popular' | 'recommended' | 'sold' | null>(null);
  const [collectionListings, setCollectionListings] = useState<Listing[]>([]);
  const [collectionMetrics, setCollectionMetrics] = useState<Map<string, ListingMetrics>>(new Map());
  const [collectionHasMore, setCollectionHasMore] = useState(false);
  const [collectionLoading, setCollectionLoading] = useState(false);
  const [collectionError, setCollectionError] = useState('');
  const collectionPageRef = useRef(0);
  const collectionLoadingRef = useRef(false);
  const collectionHasMoreRef = useRef(false);
  const collectionMetricsRef = useRef(new Map<string, ListingMetrics>());
  const collectionGenerationRef = useRef(0);
  const [hasMoreListings, setHasMoreListings] = useState(true);
  const [loadingMoreListings, setLoadingMoreListings] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const feedRef = useRef<FlatList<ListingWithMetrics>>(null);
  const pageRef = useRef(1);
  const loadingMoreRef = useRef(false);
  const fetchGenerationRef = useRef(0);
  const PAGE_SIZE = 30;
  const [gridView, setGridView] = useState(true);
  const [announcement, setAnnouncement] = useState<FeedAnnouncement | null>(null);
  const [dismissedAnnouncementId, setDismissedAnnouncementId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    setShowScrollTop(false);
    feedRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [selectedCategory, debouncedQuery, minPrice, maxPrice, cityFilter, sortOrder, verifiedOnly]);

  useEffect(() => {
    let active = true;
    const loadAnnouncement = async () => {
      const { data, error } = await supabase
        .from('announcements')
        .select('id, title, body, severity, ends_at')
        .eq('is_active', true)
        .lte('starts_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) {
        console.error('[Becho] Could not load marketplace announcements:', error);
        return;
      }

      const now = Date.now();
      const current = (data ?? []).find(
        (item) => !item.ends_at || new Date(item.ends_at).getTime() > now
      );
      if (!active) return;
      if (!current) {
        setAnnouncement(null);
        return;
      }
      setAnnouncement({
        id: String(current.id),
        title: String(current.title),
        body: String(current.body),
        severity:
          current.severity === 'success' ||
          current.severity === 'warning' ||
          current.severity === 'urgent'
            ? current.severity
            : 'info',
        ends_at: current.ends_at ? String(current.ends_at) : null,
      });
    };

    void loadAnnouncement();
    const channelTopic = [
      'marketplace-announcements',
      Date.now(),
      Math.random().toString(36).slice(2, 9),
    ].join(':');
    const channel = supabase
      .channel(channelTopic)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => {
        void loadAnnouncement();
      })
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  const fetchListings = useCallback(
    async (refresh = false) => {
      const generation = ++fetchGenerationRef.current;
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage('');

      try {
        let query = supabase
          .from('listings')
          .select(
            `id, seller_id, title, description, category, price,
             city, locality, latitude, longitude, images, status, created_at,
             profiles:seller_id (full_name, city)`
          )
          .eq('status', 'ACTIVE')
          .eq('listing_type', 'SELL') // buy & sell only; hides any legacy rental rows
          .order(sortOrder === 'newest' ? 'created_at' : 'price', { ascending: sortOrder === 'price_asc' })
          .range(0, PAGE_SIZE - 1);

        let soldQuery = supabase
          .from('listings')
          .select(
            `id, seller_id, title, description, category, price,
             city, locality, latitude, longitude, images, status, created_at,
             profiles:seller_id (full_name, city)`
          )
          .eq('status', 'SOLD')
          .eq('listing_type', 'SELL')
          .order(sortOrder === 'newest' ? 'created_at' : 'price', { ascending: sortOrder === 'price_asc' })
          .range(0, 11);

        if (selectedCategory !== 'All') {
          query = query.eq('category', selectedCategory);
          soldQuery = soldQuery.eq('category', selectedCategory);
        }
        if (minPrice.trim()) {
          query = query.gte('price', Number(minPrice));
          soldQuery = soldQuery.gte('price', Number(minPrice));
        }
        if (maxPrice.trim()) {
          query = query.lte('price', Number(maxPrice));
          soldQuery = soldQuery.lte('price', Number(maxPrice));
        }
        if (cityFilter.trim()) {
          query = query.ilike('city', `%${cityFilter.trim()}%`);
          soldQuery = soldQuery.ilike('city', `%${cityFilter.trim()}%`);
        }
        const safeSearch = debouncedQuery.trim().replace(/[(),]/g, ' ').replace(/\s+/g, ' ');
        if (safeSearch) {
          const expression = `title.ilike.%${safeSearch}%,description.ilike.%${safeSearch}%,category.ilike.%${safeSearch}%,city.ilike.%${safeSearch}%`;
          query = query.or(expression);
          soldQuery = soldQuery.or(expression);
        }

        const [activeResult, soldResult] = await Promise.all([query, soldQuery]);
        if (generation !== fetchGenerationRef.current) return;
        if (activeResult.error) throw activeResult.error;
        if (soldResult.error) {
          console.error('[Becho] Could not load sold listings:', soldResult.error);
          setFeatureMessage('Recently sold listings are unavailable with the current database policies.');
        }

        const rows = (activeResult.data ?? []) as unknown as Listing[];
        const soldRows = (soldResult.data ?? []) as unknown as Listing[];
        pageRef.current = 1;
        setHasMoreListings(rows.length === PAGE_SIZE);
        setListings(rows);
        setSoldListings(soldRows);

        try {
          const nextMetrics = await getListingMetrics([
            ...rows.map((listing) => listing.id),
            ...soldRows.map((listing) => listing.id),
          ]);
          if (generation !== fetchGenerationRef.current) return;
          setMetrics(nextMetrics);
          if (!soldResult.error) setFeatureMessage('');
        } catch (metricsError) {
          console.error('[Becho] Could not load listing metrics:', metricsError);
          // Optional engagement metrics must never block browsing or create noisy notices.
        }
      } catch (loadError) {
        console.error('[Becho] Failed to load marketplace listings:', loadError);
        const detail =
          loadError && typeof loadError === 'object' && 'message' in loadError
            ? String((loadError as { message?: string }).message)
            : loadError instanceof Error
              ? loadError.message
              : '';
        setErrorMessage(
          detail ? `${t('listingsLoadError')} — ${detail}` : t('listingsLoadError')
        );
      } finally {
        if (generation === fetchGenerationRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [selectedCategory, minPrice, maxPrice, cityFilter, debouncedQuery, sortOrder, t]
  );

  const fetchMoreListings = useCallback(async () => {
    if (!hasMoreListings || loadingMoreRef.current || loading || refreshing) return;
    loadingMoreRef.current = true;
    const generation = fetchGenerationRef.current;
    setLoadingMoreListings(true);
    try {
      const from = pageRef.current * PAGE_SIZE;
      let query = supabase
        .from('listings')
        .select(`id, seller_id, title, description, category, price, city, locality, latitude, longitude, images, status, created_at, profiles:seller_id (full_name, city)`)
        .eq('status', 'ACTIVE')
        .eq('listing_type', 'SELL')
        .order(sortOrder === 'newest' ? 'created_at' : 'price', { ascending: sortOrder === 'price_asc' })
        .range(from, from + PAGE_SIZE - 1);
      if (selectedCategory !== 'All') query = query.eq('category', selectedCategory);
      if (minPrice.trim()) query = query.gte('price', Number(minPrice));
      if (maxPrice.trim()) query = query.lte('price', Number(maxPrice));
      if (cityFilter.trim()) query = query.ilike('city', `%${cityFilter.trim()}%`);
      const safeSearch = debouncedQuery.trim().replace(/[(),]/g, ' ').replace(/\s+/g, ' ');
      if (safeSearch) query = query.or(`title.ilike.%${safeSearch}%,description.ilike.%${safeSearch}%,category.ilike.%${safeSearch}%,city.ilike.%${safeSearch}%`);
      const { data, error } = await query;
      if (generation !== fetchGenerationRef.current) return;
      if (error) throw error;
      const rows = (data ?? []) as unknown as Listing[];
      setListings((current) => {
        const known = new Set(current.map((item) => item.id));
        return [...current, ...rows.filter((item) => !known.has(item.id))];
      });
      pageRef.current += 1;
      setHasMoreListings(rows.length === PAGE_SIZE);
      if (rows.length) {
        const nextMetrics = await getListingMetrics(rows.map((item) => item.id));
        if (generation !== fetchGenerationRef.current) return;
        setMetrics((current) => new Map([...current, ...nextMetrics]));
      }
    } catch (error) {
      console.error('[Becho] Could not load more listings:', error);
      setErrorMessage('More listings could not be loaded. Scroll again to retry.');
    } finally {
      if (generation === fetchGenerationRef.current) {
        loadingMoreRef.current = false;
        setLoadingMoreListings(false);
      } else {
        loadingMoreRef.current = false;
        setLoadingMoreListings(false);
      }
    }
  }, [hasMoreListings, loading, refreshing, selectedCategory, minPrice, maxPrice, cityFilter, debouncedQuery, sortOrder]);



  const fetchCollectionPage = useCallback(async (reset = false) => {
    const collection = selectedCollection;
    if (!collection) return;
    if (collectionLoadingRef.current && !reset) return;
    if (!reset && !collectionHasMoreRef.current) return;

    if (reset) {
      collectionGenerationRef.current += 1;
      collectionPageRef.current = 0;
      setCollectionListings([]);
      setCollectionError('');
      collectionMetricsRef.current = new Map();
      collectionHasMoreRef.current = true;
      setCollectionMetrics(new Map());
      setCollectionHasMore(true);
    }
    const generation = collectionGenerationRef.current;
    const page = reset ? 0 : collectionPageRef.current;
    const from = page * PAGE_SIZE;
    collectionLoadingRef.current = true;
    setCollectionLoading(true);
    setCollectionError('');

    try {
      let query = supabase
        .from('listings')
        .select(`id, seller_id, title, description, category, price, city, locality, latitude, longitude, images, status, created_at, profiles:seller_id (full_name, city)`)
        .eq('listing_type', 'SELL')
        .eq('status', collection === 'sold' ? 'SOLD' : 'ACTIVE')
        .order(sortOrder === 'newest' ? 'created_at' : 'price', { ascending: sortOrder === 'price_asc' })
        .range(from, from + PAGE_SIZE - 1);
      if (selectedCategory !== 'All') query = query.eq('category', selectedCategory);
      if (minPrice.trim()) query = query.gte('price', Number(minPrice));
      if (maxPrice.trim()) query = query.lte('price', Number(maxPrice));
      if (cityFilter.trim()) query = query.ilike('city', `%${cityFilter.trim()}%`);
      const safeSearch = debouncedQuery.trim().replace(/[(),]/g, ' ').replace(/\s+/g, ' ');
      if (safeSearch) query = query.or(`title.ilike.%${safeSearch}%,description.ilike.%${safeSearch}%,category.ilike.%${safeSearch}%,city.ilike.%${safeSearch}%`);

      const { data, error } = await query;
      if (generation !== collectionGenerationRef.current) return;
      if (error) throw error;
      const rows = (data ?? []) as unknown as Listing[];
      let nextMetrics = new Map(collectionMetricsRef.current);
      if (rows.length) {
        try {
          const loadedMetrics = await getListingMetrics(rows.map((item) => item.id));
          if (generation !== collectionGenerationRef.current) return;
          nextMetrics = new Map(reset ? [] : collectionMetricsRef.current);
          for (const [id, value] of loadedMetrics) nextMetrics.set(id, value);
          collectionMetricsRef.current = nextMetrics;
          setCollectionMetrics(nextMetrics);
        } catch (metricsError) {
          console.warn('[Becho] Collection engagement metrics are temporarily unavailable:', metricsError);
        }
      }

      setCollectionListings((current) => {
        const combined = reset ? rows : [...current, ...rows.filter((row) => !current.some((existing) => existing.id === row.id))];
        const visible = verifiedOnly ? combined.filter((item) => nextMetrics.get(item.id)?.is_verified) : combined;
        if (collection === 'popular') {
          return [...visible].sort((a, b) => (nextMetrics.get(b.id)?.like_count ?? 0) - (nextMetrics.get(a.id)?.like_count ?? 0) || (nextMetrics.get(b.id)?.view_count ?? 0) - (nextMetrics.get(a.id)?.view_count ?? 0));
        }
        if (collection === 'recommended') {
          return [...visible].sort((a, b) => {
            const aMetric = nextMetrics.get(a.id);
            const bMetric = nextMetrics.get(b.id);
            const aScore = (aMetric?.average_rating ?? 0) * 10 + (aMetric?.like_count ?? 0) * 0.5 + (aMetric?.view_count ?? 0) * 0.1;
            const bScore = (bMetric?.average_rating ?? 0) * 10 + (bMetric?.like_count ?? 0) * 0.5 + (bMetric?.view_count ?? 0) * 0.1;
            return bScore - aScore;
          });
        }
        return visible;
      });
      collectionPageRef.current = page + 1;
      collectionHasMoreRef.current = rows.length === PAGE_SIZE;
      setCollectionHasMore(rows.length === PAGE_SIZE);
    } catch (collectionError) {
      console.error('[Becho] Could not load this collection:', collectionError);
      collectionHasMoreRef.current = false;
      setCollectionHasMore(false);
      setCollectionError('This section could not be loaded. Tap to retry.');
    } finally {
      if (generation === collectionGenerationRef.current) {
        collectionLoadingRef.current = false;
        setCollectionLoading(false);
      }
    }
  }, [selectedCollection, selectedCategory, minPrice, maxPrice, cityFilter, debouncedQuery, sortOrder, verifiedOnly]);

  useEffect(() => {
    if (!selectedCollection) {
      collectionGenerationRef.current += 1;
      collectionLoadingRef.current = false;
      collectionHasMoreRef.current = false;
      setCollectionLoading(false);
      return;
    }
    void fetchCollectionPage(true);
  }, [selectedCollection, fetchCollectionPage]);

  useFocusEffect(
    useCallback(() => {
      void fetchListings();
    }, [fetchListings])
  );

  const activeListingIds = useMemo(
    () => new Set([...listings, ...soldListings].map((listing) => listing.id)),
    [listings, soldListings]
  );
  const activeListingIdsRef = useRef(activeListingIds);
  const hasActiveListings = activeListingIds.size > 0;

  useEffect(() => {
    activeListingIdsRef.current = activeListingIds;
  }, [activeListingIds]);

  useEffect(() => {
    if (!hasActiveListings) return;

    const queuedListingIds = new Set<string>();
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const channelTopic = [
      'listing-activity-feed',
      Date.now(),
      Math.random().toString(36).slice(2, 9),
    ].join(':');
    const channel = supabase
      .channel(channelTopic)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'listing_activity_counts',
        },
        (payload) => {
          const current = payload.new as { listing_id?: string } | null;
          const previous = payload.old as { listing_id?: string } | null;
          const listingId = current?.listing_id ?? previous?.listing_id;
          if (!listingId || !activeListingIdsRef.current.has(listingId)) return;

          queuedListingIds.add(listingId);
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            const changedIds = Array.from(queuedListingIds);
            queuedListingIds.clear();
            void getListingMetrics(changedIds)
              .then((updatedMetrics) => {
                setMetrics((currentMetrics) => {
                  const next = new Map(currentMetrics);
                  updatedMetrics.forEach((value, key) => next.set(key, value));
                  return next;
                });
              })
              .catch((metricsError: unknown) => {
                console.error('[Becho] Could not refresh live listing activity:', metricsError);
                setFeatureMessage('Live listing activity is temporarily unavailable.');
              });
          }, 120);
        }
      )
      .subscribe();

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [hasActiveListings]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setSavedIds(new Set());
      setLikedIds(new Set());
      return;
    }

    void Promise.all([getSavedListingIds(user.id), getLikedListingIds(user.id)])
      .then(([saved, liked]) => {
        if (active) {
          setSavedIds(saved);
          setLikedIds(liked);
          setFeatureMessage('');
        }
      })
      .catch((loadError: unknown) => {
        console.error('[Becho] Could not load saved listings or likes:', loadError);
        if (active) {
          setFeatureMessage('Saved items and likes need the latest database migration.');
        }
      });

    return () => {
      active = false;
    };
  }, [user]);

  const displayListings = useMemo(() => {
    const filtered = verifiedOnly
      ? listings.filter((listing) => metrics.get(listing.id)?.is_verified)
      : listings;
    return [...filtered].sort((a, b) => {
      if (sortOrder === 'price_asc') return a.price - b.price;
      if (sortOrder === 'price_desc') return b.price - a.price;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [listings, metrics, sortOrder, verifiedOnly]);

  const popularListings = useMemo(
    () =>
      [...listings]
        .filter((listing) => !verifiedOnly || metrics.get(listing.id)?.is_verified)
        .sort(
        (a, b) =>
          (metrics.get(b.id)?.like_count ?? 0) - (metrics.get(a.id)?.like_count ?? 0) ||
          (metrics.get(b.id)?.view_count ?? 0) - (metrics.get(a.id)?.view_count ?? 0)
        ),
    [listings, metrics, verifiedOnly]
  );
  const recommendedListings = useMemo(
    () =>
      [...listings]
        .filter((listing) => !verifiedOnly || metrics.get(listing.id)?.is_verified)
        .sort((a, b) => {
          const aMetrics = metrics.get(a.id);
          const bMetrics = metrics.get(b.id);
          const aScore = (aMetrics?.average_rating ?? 0) * 10 +
            (aMetrics?.like_count ?? 0) * 0.5 +
            (aMetrics?.view_count ?? 0) * 0.1;
          const bScore = (bMetrics?.average_rating ?? 0) * 10 +
            (bMetrics?.like_count ?? 0) * 0.5 +
            (bMetrics?.view_count ?? 0) * 0.1;
          return bScore - aScore;
        }),
    [listings, metrics, verifiedOnly]
  );

  const toggleSave = async (listingId: string) => {
    if (!user) {
      router.push('/(tabs)/profile');
      return;
    }
    const wasSaved = savedIds.has(listingId);
    setSavedIds((current) => {
      const next = new Set(current);
      if (wasSaved) next.delete(listingId);
      else next.add(listingId);
      return next;
    });
    try {
      await setListingSaved(user.id, listingId, !wasSaved);
    } catch (saveError) {
      console.error('[Becho] Could not update saved listing:', saveError);
      setFeatureMessage('Could not save this listing. Check that the database migration is applied.');
      setSavedIds((current) => {
        const next = new Set(current);
        if (wasSaved) next.add(listingId);
        else next.delete(listingId);
        return next;
      });
    }
  };

  const toggleLike = async (listingId: string) => {
    if (!user) {
      router.push('/(tabs)/profile');
      return;
    }
    const wasLiked = likedIds.has(listingId);
    setLikedIds((current) => {
      const next = new Set(current);
      if (wasLiked) next.delete(listingId);
      else next.add(listingId);
      return next;
    });
    try {
      await setListingLiked(user.id, listingId, !wasLiked);
      const updatedMetrics = await getListingMetrics([listingId]);
      setMetrics((current) => {
        const next = new Map(current);
        const updated = updatedMetrics.get(listingId);
        if (updated) next.set(listingId, updated);
        return next;
      });
      setCollectionMetrics((current) => new Map([...current, ...updatedMetrics]));
      collectionMetricsRef.current = new Map([...collectionMetricsRef.current, ...updatedMetrics]);
    } catch (likeError) {
      console.error('[Becho] Could not update listing like:', likeError);
      setFeatureMessage('Could not update your like. Check that the database migration is applied.');
      setLikedIds((current) => {
        const next = new Set(current);
        if (wasLiked) next.add(listingId);
        else next.delete(listingId);
        return next;
      });
    }
  };

  const shareListing = async (listing: Listing) => {
    try {
      await Share.share({
        title: listing.title,
        message: `${listing.title} — ${formatListingPrice(listing)}\nbecho://listing/${listing.id}`,
      });
    } catch (shareError) {
      console.error('[Becho] Could not share listing:', shareError);
    }
  };

  const openChat = (listing: Listing) => {
    if (!user) {
      router.push('/(tabs)/profile');
      return;
    }
    if (listing.seller_id === user.id) {
      Alert.alert('Your listing', 'Use a separate buyer account to start a conversation about this item.');
      return;
    }
    router.push({
      pathname: '/chat/[listingId]',
      params: { listingId: listing.id, sellerId: listing.seller_id, title: listing.title },
    });
  };

  const renderCard = (listing: Listing, compact = false, metricsOverride?: ListingMetrics) => {
    const itemMetrics = metricsOverride ?? metrics.get(listing.id);
    const isOwner = user?.id === listing.seller_id;
    const canContact = settings.chat_enabled && listing.status === 'ACTIVE' && !isOwner;
    const canOffer = settings.offers_enabled && listing.status === 'ACTIVE' && !isOwner;
    return (
      <PremiumListingCard
        key={listing.id}
        listing={listing}
        metrics={itemMetrics}
        layout={compact ? 'compact' : gridView ? 'grid' : 'list'}
        isLiked={likedIds.has(listing.id)}
        isSaved={savedIds.has(listing.id)}
        showMetrics={!compact}
        onPress={() => router.push(`/listing/${listing.id}`)}
        onLike={() => void toggleLike(listing.id)}
        onSave={() => void toggleSave(listing.id)}
        onChat={!compact && canContact ? () => openChat(listing) : undefined}
        onOffer={!compact && canOffer ? () => router.push({ pathname: '/listing/[id]', params: { id: listing.id, openOffer: '1' } }) : undefined}
        onManage={!compact && isOwner && listing.status === 'ACTIVE' ? () => router.push({ pathname: '/orders', params: { tab: 'listings' } }) : undefined}
        onShare={!compact ? () => void shareListing(listing) : undefined}
      />
    );
  };

  const visibleCategories = showAllCategories ? BECHO_CATEGORIES : BECHO_CATEGORIES.slice(0, 7);
  const announcementTone =
    announcement?.severity === 'urgent'
      ? 'border-red-400/30 bg-red-500/10'
      : announcement?.severity === 'warning'
        ? 'border-amber-400/30 bg-amber-500/10'
        : 'border-sky-400/30 bg-sky-500/10';
  const announcementIcon =
    announcement?.severity === 'urgent' || announcement?.severity === 'warning'
      ? 'warning-outline'
      : announcement?.severity === 'success'
        ? 'checkmark-circle-outline'
        : 'information-circle-outline';
  const announcementColor =
    announcement?.severity === 'urgent'
      ? '#fca5a5'
      : announcement?.severity === 'warning'
        ? '#fcd34d'
        : announcement?.severity === 'success'
          ? '#86efac'
          : '#7dd3fc';
  const header = (
    <View className="pb-3">
      {announcement && announcement.id !== dismissedAnnouncementId && (
        <View className={`mx-4 mb-3 flex-row items-start rounded-xl border p-3 ${announcementTone}`}>
          <Ionicons name={announcementIcon} size={19} color={announcementColor} />
          <View className="mx-2 flex-1">
            <Text className="text-base font-bold tracking-tight text-white">{announcement.title}</Text>
            <Text className="mt-1 text-xs leading-5 text-gray-200">{announcement.body}</Text>
          </View>
          <TouchableOpacity
            onPress={() => setDismissedAnnouncementId(announcement.id)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss announcement"
            hitSlop={8}
          >
            <Ionicons name="close" size={17} color="#d1d5db" />
          </TouchableOpacity>
        </View>
      )}

      <View className="mx-4 mb-3 overflow-hidden rounded-xl border" style={{ borderColor: theme.border }}>
        <LinearGradient
          colors={[theme.surface, theme.surface, theme.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ paddingHorizontal: 18, paddingVertical: 18, borderLeftWidth: 3, borderLeftColor: theme.primary }}
        >
          <Text className="text-[10px] font-extrabold uppercase tracking-[1.5px]" style={{ color: theme.primary }}>
            {user ? t('yourMarketplace') : t('localMarketplace')}
          </Text>
          <View className="mt-1 flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-xl font-extrabold tracking-tight text-white" numberOfLines={1}>
                {user ? `${t('welcomeBack')}${profile?.full_name ? `, ${profile.full_name.split(/\s+/)[0]}` : ''}` : t('findSomethingWorthKeeping')}
              </Text>
              <Text className="mt-1 text-[12px] leading-5 text-gray-400">
                {user ? t('yourMarketplaceSubtitle') : t('discoverNeighborhoodFinds')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push(user ? '/(tabs)/orders' : '/(tabs)/profile')}
              className="flex-row items-center rounded-md border px-3 py-2"
              style={{ backgroundColor: `${theme.primary}10`, borderColor: `${theme.primary}48` }}
              accessibilityRole="button"
              accessibilityLabel={user ? t('activity') : t('signIn')}
            >
              <Text className="text-[11px] font-extrabold" style={{ color: theme.primary }}>{user ? 'Activity' : 'Sign in'}</Text>
              <Ionicons name="arrow-forward" size={13} color={theme.primary} style={{ marginLeft: 5 }} />
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </View>

      <TourTarget id="home-search" style={{ marginHorizontal: 16 }}>
        <View
          className="flex-row items-center rounded-lg border px-3"
          style={{ backgroundColor: theme.surface, borderColor: theme.border }}
        >
          <Ionicons name="search-outline" size={19} color={BECHO_COLORS.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t('searchListings')}
            placeholderTextColor={BECHO_COLORS.textMuted}
            className="h-[50px] flex-1 px-3 text-sm text-white"
            returnKeyType="search"
            accessibilityLabel="Search listings"
          />
          {!!searchQuery && (
            <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={BECHO_COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </TourTarget>

      <View className="mt-3 flex-row px-4">
        <View className="flex-1" />
        <TouchableOpacity
          onPress={() => { setGridView((current) => !current); setShowScrollTop(false); }}
          className="h-9 w-9 items-center justify-center rounded-lg border bg-[#18232D]"
          accessibilityRole="button"
          accessibilityLabel={gridView ? 'Switch to list view' : 'Switch to grid view'}
        >
          <Ionicons name={gridView ? 'list-outline' : 'grid-outline'} size={18} color="#d1d5db" />
        </TouchableOpacity>
      </View>

      <TourTarget id="home-categories" style={{ width: '100%' }}>
        <View className="mt-4 flex-row items-center justify-between px-4">
          <Text className="text-base font-bold tracking-tight text-white">{t('browseCategories')}</Text>
          <TouchableOpacity onPress={() => setShowAllCategories((current) => !current)}>
            <Text className="text-xs font-semibold text-[#8DB6A7]">
              {showAllCategories ? t('showLess') : t('showAll')}
            </Text>
          </TouchableOpacity>
        </View>
        <View className="flex-row flex-wrap px-3 pt-2">
          {[
            { key: 'All', icon: 'apps-outline' as const },
            ...visibleCategories.map((category) => ({
              key: category,
              icon: CATEGORY_ICONS[category] ?? 'grid-outline',
            })),
          ].map(({ key, icon }) => {
            const active = selectedCategory === key;
            return (
              <View key={key} className="w-1/4 p-1">
                <TouchableOpacity
                  onPress={() => { setSelectedCategory(key); setShowScrollTop(false); feedRef.current?.scrollToOffset({ offset: 0, animated: true }); }}
                  className="min-h-[66px] items-center justify-center rounded-lg border px-1.5 py-2"
                  style={{
                    backgroundColor: active ? `${theme.primary}1A` : theme.surface,
                    borderColor: active ? theme.primary : theme.border,
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Ionicons name={icon} size={21} color={active ? theme.primary : '#9ca3af'} />
                  <Text
                    className="mt-1.5 text-center text-[10px] font-semibold"
                    style={{ color: active ? theme.primary : '#d1d5db' }}
                    numberOfLines={1}
                  >
                    {key === 'All' ? t('categoryAll') : t(CATEGORY_TRANSLATION_KEYS[key] ?? 'browseCategories')}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      </TourTarget>

      {popularListings.length > 0 && (
        <View className="mt-4">
          <View className="mb-2 flex-row items-center justify-between px-4">
            <View>
              <Text className="text-base font-bold tracking-tight text-white">{t('popularNearYou')}</Text>
              <Text className="mt-1 text-xs text-gray-500">{t('mostLiked')}</Text>
            </View>
            <TouchableOpacity onPress={() => setSelectedCollection('popular')}>
              <Text className="text-xs font-semibold text-[#8DB6A7]">
                {t('showMore')}
              </Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingLeft: 16 }}>
            {popularListings.slice(0, 4).map((listing) =>
              renderCard(listing, true)
            )}
          </ScrollView>
        </View>
      )}

      {recommendedListings.length > 0 && (
        <View className="mt-5">
          <View className="mb-2 flex-row items-center justify-between px-4">
            <View>
              <Text className="text-sm font-bold text-white">{t('recommended')}</Text>
              <Text className="mt-1 text-xs text-gray-500">{t('wellLiked')}</Text>
            </View>
            <TouchableOpacity onPress={() => setSelectedCollection('recommended')}>
              <Text className="text-xs font-semibold" style={{ color: theme.primary }}>
                {t('showMore')}
              </Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingLeft: 16 }}>
            {recommendedListings.slice(0, 3).map((listing) =>
              renderCard(listing, true)
            )}
          </ScrollView>
        </View>
      )}

      {soldListings.length > 0 && (
        <View className="mt-5">
          <View className="mb-2 flex-row items-center justify-between px-4">
            <View>
              <Text className="text-sm font-bold text-white">{t('recentlySold')}</Text>
              <Text className="mt-1 text-xs text-gray-500">{t('popularFinds')}</Text>
            </View>
            <TouchableOpacity onPress={() => setSelectedCollection('sold')}>
              <Text className="text-xs font-semibold" style={{ color: theme.primary }}>
                {t('showMore')}
              </Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingLeft: 16 }}>
            {soldListings.slice(0, 3).map((listing) =>
              renderCard(listing, true)
            )}
          </ScrollView>
        </View>
      )}

      <View className="mt-5 flex-row items-end justify-between px-4">
        <View>
          <Text className="text-sm font-bold text-white">
            {selectedCategory === 'All'
              ? t('latestListings')
              : t(CATEGORY_TRANSLATION_KEYS[selectedCategory] ?? 'latestListings')}
          </Text>
          <Text className="mt-0.5 text-xs text-gray-500">
            {loading
              ? t('updatingResults')
              : `${displayListings.length} ${displayListings.length === 1 ? t('result') : t('results')}`}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => setShowFilters(true)}
          className="flex-row items-center rounded-full bg-[#18232D] px-3 py-2"
          accessibilityRole="button"
          accessibilityLabel={t('filters')}
        >
          <Ionicons name="filter-outline" size={14} color="#d1d5db" />
          <Text className="ml-1.5 text-xs font-semibold text-gray-300">{t('filters')}</Text>
        </TouchableOpacity>
      </View>

      {!!(featureMessage || settingsError) && (
        <View className="mx-4 mt-3 rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-2">
          <Text className="text-xs text-amber-200">{featureMessage || settingsError}</Text>
        </View>
      )}
      {!!errorMessage && (
        <View className="mx-4 mt-3 flex-row items-center justify-between rounded-xl border border-red-400/20 bg-red-400/10 px-3 py-2">
          <Text className="text-xs text-red-200">{errorMessage}</Text>
          <TouchableOpacity
            onPress={() => void fetchListings(true)}
            disabled={refreshing}
            className="ml-3 rounded-full bg-red-400/15 px-3 py-1.5"
            accessibilityRole="button"
            accessibilityLabel={t('retry')}
          >
            <Text className="text-xs font-semibold text-red-100">{t('retry')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <View className="flex-1" style={{ backgroundColor: theme.background }}>
      {loading && listings.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={theme.primary} />
          <Text className="mt-3 text-sm text-gray-400">Finding good picks nearby…</Text>
        </View>
      ) : (
        <FlatList
          ref={feedRef}
          automaticallyAdjustKeyboardInsets
          key={gridView ? 'grid' : 'list'}
          data={displayListings}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => renderCard(item)}
          numColumns={gridView ? 2 : 1}
          columnWrapperStyle={gridView ? { justifyContent: 'space-between', paddingHorizontal: 16 } : undefined}
          contentContainerStyle={{ paddingBottom: 36 }}
          ListHeaderComponent={header}
          onEndReached={() => void fetchMoreListings()}
          onEndReachedThreshold={0.55}
          onScroll={(event) => setShowScrollTop(event.nativeEvent.contentOffset.y > 520)}
          scrollEventThrottle={16}
          ListFooterComponent={loadingMoreListings ? <View className="py-5"><ActivityIndicator color={theme.primary} /></View> : null}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void fetchListings(true)}
              tintColor={theme.primary}
            />
          }
          ListEmptyComponent={
            <View className="items-center px-8 py-12">
              <Ionicons name="search-outline" size={36} color={BECHO_COLORS.textMuted} />
              <Text className="mt-3 text-base font-bold text-white">{t('noListings')}</Text>
              <Text className="mt-1 text-center text-sm text-gray-400">
                {t('clearSearch')}
              </Text>
            </View>
          }
        />
      )}

      <ScrollToTopButton visible={showScrollTop} onPress={() => feedRef.current?.scrollToOffset({ offset: 0, animated: true })} />

      <Modal
        visible={selectedCollection !== null}
        animationType="slide"
        presentationStyle="fullScreen"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setSelectedCollection(null)}
      >
        <View className="flex-1" style={{ backgroundColor: theme.background, paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 8) }}>
          <View className="flex-row items-center justify-between border-b px-4 pb-4 pt-2" style={{ borderColor: theme.border }}>
            <View className="flex-1">
              <Text className="text-xl font-extrabold text-white">
                {selectedCollection === 'popular' ? t('popularNearYou') : selectedCollection === 'recommended' ? t('recommended') : t('recentlySold')}
              </Text>
              <Text className="mt-1 text-xs text-gray-400">{`${collectionListings.length}${collectionHasMore ? '+' : ''} listings loaded`}</Text>
            </View>
            <TouchableOpacity onPress={() => setSelectedCollection(null)} className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: theme.surface }} accessibilityLabel="Close section">
              <Ionicons name="close" size={21} color={theme.text} />
            </TouchableOpacity>
          </View>
          <FlatList
            key={selectedCollection ?? 'none'}
            data={collectionListings}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => renderCard(item, false, collectionMetrics.get(item.id))}
            numColumns={gridView ? 2 : 1}
            columnWrapperStyle={gridView ? { justifyContent: 'space-between', paddingHorizontal: 16 } : undefined}
            contentContainerStyle={{ paddingTop: 14, paddingBottom: 36 }}
            onEndReached={() => void fetchCollectionPage(false)}
            onEndReachedThreshold={0.6}
            ListFooterComponent={collectionLoading && collectionListings.length > 0 ? <View className="py-5"><ActivityIndicator color={theme.primary} /></View> : collectionError && collectionListings.length > 0 ? <TouchableOpacity onPress={() => void fetchCollectionPage(false)} className="py-5"><Text className="text-center text-xs font-semibold" style={{ color: theme.primary }}>Retry loading more</Text></TouchableOpacity> : null}
            ListEmptyComponent={<View className="items-center py-16">{collectionLoading ? <ActivityIndicator color={theme.primary} /> : collectionError ? <TouchableOpacity onPress={() => void fetchCollectionPage(true)}><Text className="text-sm font-semibold" style={{ color: theme.primary }}>{collectionError}</Text></TouchableOpacity> : <Text className="text-sm text-gray-400">No listings in this section yet.</Text>}</View>}
          />
          <TouchableOpacity onPress={() => setSelectedCollection(null)} className="mx-4 mb-4 items-center rounded-xl border py-3" style={{ borderColor: theme.border, backgroundColor: theme.surface }}>
            <Text className="text-sm font-semibold" style={{ color: theme.primary }}>{t('showLess')}</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      <Modal
        visible={showFilters}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setShowFilters(false)}
      >
        <WithModalInsets>
          {(insets) => (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View className="flex-1 justify-end bg-black/60">
          <TouchableOpacity className="flex-1" onPress={() => setShowFilters(false)} />
          <View
            className="rounded-t-3xl border-t px-5 pb-8 pt-5"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
              maxHeight: '85%',
              paddingBottom: Math.max(insets.bottom, 0) + 24,
            }}
          >
            <ScrollView automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View className="mb-5 flex-row items-center justify-between">
              <View>
                <Text className="text-lg font-bold text-white">{t('filterListings')}</Text>
                <Text className="mt-1 text-xs text-gray-400">{t('narrowLocalResults')}</Text>
              </View>
              <TouchableOpacity onPress={() => setShowFilters(false)} accessibilityLabel="Close filters">
                <Ionicons name="close" size={22} color="#d1d5db" />
              </TouchableOpacity>
            </View>
            <Text className="mb-2 text-xs font-semibold text-gray-300">{t('sortBy')}</Text>
            <View className="mb-4 flex-row flex-wrap">
              {([
                ['newest', t('newest')],
                ['price_asc', t('priceLowHigh')],
                ['price_desc', t('priceHighLow')],
              ] as const).map(([key, label]) => {
                const active = sortOrder === key;
                return (
                  <TouchableOpacity
                    key={key}
                    onPress={() => setSortOrder(key)}
                    className="mr-2 mb-2 rounded-full border px-3 py-2"
                    style={{
                      backgroundColor: active ? `${theme.primary}1A` : theme.background,
                      borderColor: active ? theme.primary : theme.border,
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text className="text-[11px] font-semibold" style={{ color: active ? theme.primary : '#d1d5db' }}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text className="mb-2 text-xs font-semibold text-gray-300">{t('priceRange')}</Text>
            <View className="mb-4 flex-row">
              <TextInput
                value={minPrice}
                onChangeText={setMinPrice}
                placeholder={t('minimum')}
                placeholderTextColor={BECHO_COLORS.textMuted}
                keyboardType="numeric"
                className="mr-2 h-12 flex-1 rounded-xl border px-3 text-white"
                style={{ backgroundColor: theme.background, borderColor: theme.border }}
                accessibilityLabel="Minimum price"
              />
              <TextInput
                value={maxPrice}
                onChangeText={setMaxPrice}
                placeholder={t('maximum')}
                placeholderTextColor={BECHO_COLORS.textMuted}
                keyboardType="numeric"
                className="h-12 flex-1 rounded-xl border px-3 text-white"
                style={{ backgroundColor: theme.background, borderColor: theme.border }}
                accessibilityLabel="Maximum price"
              />
            </View>
            <Text className="mb-2 text-xs font-semibold text-gray-300">{t('city')}</Text>
            <TextInput
              value={cityFilter}
              onChangeText={setCityFilter}
              placeholder={t('anyCity')}
              placeholderTextColor={BECHO_COLORS.textMuted}
              className="mb-4 h-12 rounded-xl border px-3 text-white"
              style={{ backgroundColor: theme.background, borderColor: theme.border }}
              accessibilityLabel="Filter by city"
            />
            <View
              className="mb-4 flex-row items-center justify-between rounded-xl border px-3 py-2.5"
              style={{ backgroundColor: theme.background, borderColor: theme.border }}
            >
              <View className="flex-1 pr-3">
                <Text className="text-sm font-semibold text-gray-200">{t('verifiedOnly')}</Text>
                <Text className="mt-0.5 text-[11px] text-gray-500">{t('hideUnverified')}</Text>
              </View>
              <Switch
                value={verifiedOnly}
                onValueChange={setVerifiedOnly}
                trackColor={{ true: theme.primary, false: '#374151' }}
                thumbColor="#f9fafb"
                accessibilityLabel={t('verifiedOnly')}
              />
            </View>
            <View className="flex-row">
              <TouchableOpacity
                onPress={() => {
                  setMinPrice('');
                  setMaxPrice('');
                  setCityFilter('');
                  setSortOrder('newest');
                  setVerifiedOnly(false);
                }}
                className="mr-3 flex-1 items-center rounded-xl border py-3"
                style={{ borderColor: theme.border }}
              >
                <Text className="font-semibold text-gray-300">{t('clear')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { setShowFilters(false); setShowScrollTop(false); feedRef.current?.scrollToOffset({ offset: 0, animated: true }); }}
                className="flex-1 items-center rounded-xl py-3"
                style={{ backgroundColor: theme.primary }}
              >
                <Text className="font-bold text-[#0B1713]">
                  {t('showResults')} {displayListings.length}{' '}
                  {displayListings.length === 1 ? t('result') : t('results')}
                </Text>
              </TouchableOpacity>
            </View>
            </ScrollView>
          </View>
        </View>
        </KeyboardAvoidingView>
          )}
        </WithModalInsets>
      </Modal>
    </View>
  );
}
