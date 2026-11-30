import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useRef } from 'react';
import { Animated, Image, Pressable, TouchableOpacity, View } from 'react-native';
import { useAppPreferences } from '../lib/app-preferences';
import { formatListingPrice, formatTimeAgo, type Listing } from '../lib/listings';
import type { ListingMetrics } from '../lib/marketplace';
import { AppText as Text } from './app-text';

export type ListingCardLayout = 'grid' | 'list' | 'compact';

interface UnifiedListingCardProps {
  listing: Listing;
  metrics?: ListingMetrics;
  isLiked?: boolean;
  isSaved?: boolean;
  onToggleLike?: () => void;
  onToggleSave?: () => void;
  onOpenInsights?: () => void;
  onChat?: () => void;
  onShare?: () => void;
  onAction?: () => void;
  actionLabel?: string;
  badgeText?: string;
  layout?: ListingCardLayout;
  isOwner?: boolean;
}

export function UnifiedListingCard({
  listing,
  metrics,
  isLiked = false,
  isSaved = false,
  onToggleLike,
  onToggleSave,
  onOpenInsights,
  onChat,
  onShare,
  onAction,
  actionLabel,
  badgeText,
  layout = 'grid',
  isOwner = false,
}: UnifiedListingCardProps) {
  const router = useRouter();
  const { theme } = useAppPreferences();
  const scale = useRef(new Animated.Value(1)).current;
  const cover = listing.images?.[0];
  const compact = layout === 'compact';
  const horizontal = layout === 'list';
  const imageHeight = compact ? 116 : horizontal ? 148 : 150;

  const openListing = () => router.push(`/listing/${listing.id}`);
  const animate = (toValue: number) => Animated.spring(scale, {
    toValue,
    useNativeDriver: true,
    speed: 24,
    bounciness: 4,
  }).start();

  return (
    <Animated.View
      style={{
        flex: horizontal ? undefined : 1,
        width: compact ? 208 : horizontal ? '100%' : undefined,
        marginRight: compact ? 12 : 0,
        marginBottom: compact ? 0 : 14,
        transform: [{ scale }],
      }}
    >
      <Pressable
        onPress={openListing}
        onPressIn={() => animate(0.985)}
        onPressOut={() => animate(1)}
        accessibilityRole="button"
        accessibilityLabel={`View ${listing.title}`}
        style={{
          backgroundColor: theme.surface,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 22,
          overflow: 'hidden',
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 7 },
          shadowOpacity: theme.isLight ? 0.08 : 0.22,
          shadowRadius: 14,
          elevation: 4,
          flexDirection: horizontal ? 'row' : 'column',
        }}
      >
        <View style={{ height: imageHeight, width: horizontal ? 124 : '100%', backgroundColor: theme.background, position: 'relative' }}>
          {cover ? (
            <Image source={{ uri: cover }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="image-outline" size={30} color={theme.muted} />
            </View>
          )}
          <View style={{ position: 'absolute', top: 9, left: 9 }}>
            <View style={{ backgroundColor: listing.status === 'SOLD' ? '#b91c1c' : theme.primary, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 99 }}>
              <Text style={{ color: listing.status === 'SOLD' ? '#fff' : '#052e16', fontSize: 9, fontWeight: '900' }}>
                {badgeText || (listing.status === 'SOLD' ? 'SOLD' : 'FOR SALE')}
              </Text>
            </View>
          </View>
          {metrics?.is_verified && (
            <View style={{ position: 'absolute', bottom: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(5,46,22,0.9)', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 4 }}>
              <Ionicons name="shield-checkmark" size={11} color="#86efac" />
              <Text style={{ color: '#bbf7d0', fontSize: 9, fontWeight: '800' }}>VERIFIED</Text>
            </View>
          )}
          {(onToggleLike || onToggleSave) && (
            <View style={{ position: 'absolute', top: 8, right: 8, flexDirection: 'row', gap: 6 }}>
              {onToggleLike && (
                <TouchableOpacity onPress={onToggleLike} accessibilityRole="button" accessibilityLabel={isLiked ? 'Unlike listing' : 'Like listing'} style={actionIconStyle}>
                  <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={16} color={isLiked ? '#fb7185' : '#fff'} />
                </TouchableOpacity>
              )}
              {onToggleSave && (
                <TouchableOpacity onPress={onToggleSave} accessibilityRole="button" accessibilityLabel={isSaved ? 'Remove saved listing' : 'Save listing'} style={actionIconStyle}>
                  <Ionicons name={isSaved ? 'bookmark' : 'bookmark-outline'} size={15} color={isSaved ? theme.primary : '#fff'} />
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        <View style={{ flex: 1, padding: compact ? 11 : 13, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <Text numberOfLines={1} style={{ color: theme.primary, fontSize: compact ? 15 : 17, fontWeight: '900', flex: 1 }}>
              {formatListingPrice(listing)}
            </Text>
            {!compact && <Text style={{ color: theme.muted, fontSize: 9 }}>{formatTimeAgo(listing.created_at)}</Text>}
          </View>
          <Text numberOfLines={2} style={{ color: theme.text, fontSize: 13, lineHeight: 18, fontWeight: '800', marginTop: 5 }}>
            {listing.title}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
            <Ionicons name="location-outline" size={12} color={theme.primary} />
            <Text numberOfLines={1} style={{ color: theme.muted, fontSize: 10, marginLeft: 4, flex: 1 }}>
              {listing.locality ? `${listing.locality}, ${listing.city}` : listing.city} · {listing.category}
            </Text>
          </View>
          {!compact && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: theme.border, marginTop: 10, paddingTop: 9 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Ionicons name="eye-outline" size={13} color={theme.muted} />
                  <Text style={{ color: theme.text, fontSize: 10, fontWeight: '700' }}>{metrics?.view_count ?? 0}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Ionicons name="heart" size={12} color="#fb7185" />
                  <Text style={{ color: theme.text, fontSize: 10, fontWeight: '700' }}>{metrics?.like_count ?? 0}</Text>
                </View>
                {Boolean(metrics?.review_count) && <Text style={{ color: theme.muted, fontSize: 10 }}>★ {metrics?.average_rating.toFixed(1)}</Text>}
              </View>
              <TouchableOpacity onPress={onOpenInsights || openListing} accessibilityRole="button" accessibilityLabel="View listing activity details">
                <Text style={{ color: theme.primary, fontSize: 10, fontWeight: '800' }}>Details ›</Text>
              </TouchableOpacity>
            </View>
          )}
          {(onChat || onShare || onAction) && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10 }}>
              {isOwner && listing.status === 'ACTIVE' && !onAction ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingVertical: 8, backgroundColor: `${theme.primary}18` }}>
                  <Text style={{ color: theme.primary, fontSize: 10, fontWeight: '800' }}>YOUR LISTING</Text>
                </View>
              ) : null}
              {onChat && listing.status === 'ACTIVE' && <TouchableOpacity onPress={onChat} style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, borderRadius: 10, paddingVertical: 8, backgroundColor: theme.primary }}><Ionicons name="chatbubble-ellipses-outline" size={13} color="#052e16" /><Text style={{ color: '#052e16', fontSize: 10, fontWeight: '900' }}>Chat</Text></TouchableOpacity>}
              {onAction && <TouchableOpacity onPress={onAction} style={{ flex: 1, alignItems: 'center', borderRadius: 10, paddingVertical: 8, backgroundColor: theme.primary }}><Text style={{ color: '#052e16', fontSize: 10, fontWeight: '900' }}>{actionLabel || 'Open'}</Text></TouchableOpacity>}
              {onShare && <TouchableOpacity onPress={onShare} accessibilityRole="button" accessibilityLabel="Share listing" style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.background }}><Ionicons name="share-social-outline" size={15} color={theme.text} /></TouchableOpacity>}
            </View>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const actionIconStyle = {
  width: 32,
  height: 32,
  borderRadius: 16,
  backgroundColor: 'rgba(9,13,22,0.78)',
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.14)',
};
