import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInUp } from 'react-native-reanimated';
import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { useAppPreferences } from '../lib/app-preferences';
import { formatListingPrice, formatTimeAgo, type Listing } from '../lib/listings';
import type { ListingMetrics } from '../lib/marketplace';
import { AppText as Text } from './app-text';

type Layout = 'grid' | 'list' | 'compact';
export interface PremiumListingCardProps {
  listing: Listing; metrics?: ListingMetrics; layout?: Layout; isLiked?: boolean; isSaved?: boolean; showMetrics?: boolean;
  onPress?: () => void; onLike?: () => void; onSave?: () => void; onChat?: () => void; onOffer?: () => void; onManage?: () => void; onShare?: () => void; onInsights?: () => void; onRelist?: () => void;
}
function ActionIcon({ icon, label, onPress, color }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress?: () => void; color: string }) {
  if (!onPress) return null;
  return <TouchableOpacity onPress={onPress} activeOpacity={0.72} accessibilityRole="button" accessibilityLabel={label} hitSlop={7} style={{ width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(7,12,18,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' }}><Ionicons name={icon} size={15} color={color} /></TouchableOpacity>;
}
export function PremiumListingCard({ listing, metrics, layout = 'grid', isLiked = false, isSaved = false, showMetrics = true, onPress, onLike, onSave, onChat, onOffer, onManage, onShare, onInsights, onRelist }: PremiumListingCardProps) {
  const { theme } = useAppPreferences();
  const compact = layout === 'compact';
  const horizontal = layout === 'list';
  const imageHeight = compact ? 120 : horizontal ? 140 : 158;
  const imageWidth = horizontal ? 150 : undefined;
  const sold = listing.status === 'SOLD';
  return (
    <Animated.View entering={FadeInUp.duration(240).springify().damping(20)} style={{ flex: horizontal || compact ? undefined : 1, width: compact ? 218 : horizontal ? '100%' : undefined, flexDirection: horizontal ? 'row' : 'column', marginBottom: compact ? 0 : 13, marginRight: compact ? 12 : 0, backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: 12, overflow: 'hidden' }}>
      <View style={{ width: imageWidth, height: imageHeight, backgroundColor: theme.background, position: 'relative' }}>
        <TouchableOpacity onPress={onPress} activeOpacity={0.92} accessibilityRole="button" accessibilityLabel={`Open ${listing.title}`} style={{ flex: 1 }}>
          {listing.images?.[0] ? <Image source={{ uri: listing.images[0] }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={180} cachePolicy="memory-disk" recyclingKey={listing.id} /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="image-outline" size={28} color={theme.muted} /></View>}
        </TouchableOpacity>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 54, backgroundColor: 'rgba(5,10,16,0.26)' }} />
        <View style={{ position: 'absolute', left: 9, top: 9, right: 9, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ backgroundColor: 'rgba(8,13,19,0.84)', borderRadius: 5, paddingHorizontal: 7, paddingVertical: 4 }}><Text style={{ color: '#F5F7F8', fontSize: 9, fontWeight: '800', letterSpacing: 0.6 }}>{sold ? 'SOLD' : 'FOR SALE'}</Text></View>
          <View style={{ flexDirection: 'row', gap: 5 }}><ActionIcon icon={isLiked ? 'heart' : 'heart-outline'} label={isLiked ? 'Unlike listing' : 'Like listing'} onPress={onLike} color={isLiked ? '#F27D86' : '#FFFFFF'} /><ActionIcon icon={isSaved ? 'bookmark' : 'bookmark-outline'} label={isSaved ? 'Remove saved listing' : 'Save listing'} onPress={onSave} color={isSaved ? theme.primary : '#FFFFFF'} /></View>
        </View>
        <View style={{ position: 'absolute', bottom: 9, left: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={{ color: '#F4F6F7', fontSize: 10, fontWeight: '700' }}>{listing.category}</Text>{metrics?.is_verified ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Ionicons name="shield-checkmark" size={12} color="#C7E0D5" /><Text style={{ color: '#D8EAE3', fontSize: 9, fontWeight: '700' }}>Verified</Text></View> : null}</View>
      </View>
      <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 12, paddingTop: 11, paddingBottom: 11, justifyContent: 'space-between' }}>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 }}><Text style={{ color: theme.primary, fontSize: 17, fontWeight: '800', letterSpacing: -0.3 }} numberOfLines={1}>{formatListingPrice(listing)}</Text><Text style={{ color: theme.muted, fontSize: 9 }}>{formatTimeAgo(listing.created_at)}</Text></View>
          <TouchableOpacity onPress={onPress} activeOpacity={0.75} accessibilityRole="button"><Text numberOfLines={2} style={{ color: theme.text, fontSize: 13, fontWeight: '700', lineHeight: 18, marginTop: 5 }}>{listing.title}</Text></TouchableOpacity>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 7, gap: 5 }}><Ionicons name="location-outline" size={12} color={theme.muted} /><Text numberOfLines={1} style={{ color: theme.muted, fontSize: 10, flex: 1 }}>{listing.locality ? `${listing.locality}, ` : ''}{listing.city}</Text></View>
          {listing.profiles?.full_name ? <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 5, gap: 5 }}><Ionicons name="person-outline" size={11} color={theme.muted} /><Text numberOfLines={1} style={{ color: theme.muted, fontSize: 10, flex: 1 }}>{listing.profiles.full_name}</Text></View> : null}
        </View>
        {!compact && showMetrics ? <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 8, marginTop: 9 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 12 }}><Ionicons name="eye-outline" size={12} color={theme.muted} /><Text style={{ color: theme.muted, fontSize: 10 }}>{metrics?.view_count ?? 0}</Text></View><View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Ionicons name="heart-outline" size={12} color={theme.muted} /><Text style={{ color: theme.muted, fontSize: 10 }}>{metrics?.like_count ?? 0}</Text></View>{metrics?.review_count ? <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4 }}><Ionicons name="star" size={11} color="#D5B16E" /><Text style={{ color: theme.text, fontSize: 10, fontWeight: '700' }}>{metrics.average_rating.toFixed(1)}</Text></View> : null}</View> : null}
        {!compact ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 }}>
          {onChat ? <TouchableOpacity onPress={onChat} activeOpacity={0.78} style={{ flex: 1, minHeight: 33, alignItems: 'center', justifyContent: 'center', borderRadius: 6, backgroundColor: theme.primary }}><Text style={{ color: '#0B1713', fontSize: 10, fontWeight: '800' }}>Message</Text></TouchableOpacity> : null}
          {onOffer ? <TouchableOpacity onPress={onOffer} activeOpacity={0.78} style={{ flex: 1, minHeight: 33, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.background }}><Text style={{ color: theme.text, fontSize: 10, fontWeight: '700' }}>Make offer</Text></TouchableOpacity> : null}
          {onManage ? <TouchableOpacity onPress={onManage} activeOpacity={0.78} style={{ flex: 1, minHeight: 33, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: theme.border }}><Text style={{ color: theme.primary, fontSize: 10, fontWeight: '700' }}>Manage</Text></TouchableOpacity> : null}
          {onShare ? <TouchableOpacity onPress={onShare} activeOpacity={0.78} accessibilityRole="button" accessibilityLabel="Share listing" style={{ width: 34, height: 33, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: theme.border }}><Ionicons name="share-outline" size={14} color={theme.muted} /></TouchableOpacity> : null}
          {onInsights ? <TouchableOpacity onPress={onInsights} activeOpacity={0.78} style={{ flex: 1, minHeight: 33, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: theme.border }}><Text style={{ color: theme.primary, fontSize: 10, fontWeight: '700' }}>Insights</Text></TouchableOpacity> : null}
          {onRelist ? <TouchableOpacity onPress={onRelist} activeOpacity={0.78} style={{ flex: 1, minHeight: 33, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: theme.border }}><Text style={{ color: theme.primary, fontSize: 10, fontWeight: '700' }}>Relist</Text></TouchableOpacity> : null}
        </View> : null}
      </View>
    </Animated.View>
  );
}
