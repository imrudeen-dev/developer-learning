import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import { useAppPreferences } from '../lib/app-preferences';
import { formatTimeAgo } from '../lib/listings';
import type { ListingMetrics } from '../lib/marketplace';
import { supabase } from '../lib/supabase';
import { AppText as Text } from './app-text';

interface ActivityEntry {
  viewer_id?: string;
  user_id?: string;
  full_name?: string | null;
  city?: string | null;
  viewed_at?: string;
  liked_at?: string;
}

interface ActivityPayload {
  can_view_identities?: boolean;
  views?: ActivityEntry[];
  likes?: ActivityEntry[];
}

export function ListingInsightsModal({
  visible,
  onClose,
  listingId,
  listingTitle,
  metrics,
}: {
  visible: boolean;
  onClose: () => void;
  listingId: string;
  listingTitle: string;
  metrics: ListingMetrics | null;
}) {
  const router = useRouter();
  const { theme } = useAppPreferences();
  const [tab, setTab] = useState<'views' | 'likes'>('views');
  const [loading, setLoading] = useState(false);
  const [canViewIdentities, setCanViewIdentities] = useState(false);
  const [views, setViews] = useState<ActivityEntry[]>([]);
  const [likes, setLikes] = useState<ActivityEntry[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible || !listingId) return;
    let active = true;
    setLoading(true);
    setError('');
    supabase
      .rpc('get_listing_activity_details', { p_listing_id: listingId })
      .then(({ data, error: rpcError }) => {
        if (!active) return;
        if (rpcError) throw rpcError;
        const payload = (data ?? {}) as ActivityPayload;
        const allowed = payload.can_view_identities === true;
        setCanViewIdentities(allowed);
        setViews(allowed ? payload.views ?? [] : []);
        setLikes(allowed ? payload.likes ?? [] : []);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        console.error('[Becho] Could not load listing activity details:', loadError);
        setError('Activity details are temporarily unavailable. Please try again later.');
        setViews([]);
        setLikes([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [visible, listingId]);

  const activeList = tab === 'views' ? views : likes;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.72)' }}>
        <View style={{ maxHeight: '84%', backgroundColor: theme.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderColor: theme.border, padding: 20 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={{ color: theme.primary, fontSize: 10, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1 }}>Listing performance</Text>
              <Text numberOfLines={1} style={{ color: theme.text, fontSize: 17, fontWeight: '800', marginTop: 3 }}>{listingTitle}</Text>
            </View>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Close activity details" style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
            {(['views', 'likes'] as const).map((key) => {
              const selected = tab === key;
              const accent = key === 'likes' ? '#f43f5e' : theme.primary;
              const value = key === 'views' ? metrics?.view_count ?? 0 : metrics?.like_count ?? 0;
              return (
                <TouchableOpacity key={key} onPress={() => setTab(key)} style={{ flex: 1, paddingVertical: 11, borderRadius: 14, alignItems: 'center', backgroundColor: selected ? `${accent}20` : theme.background, borderWidth: 1, borderColor: selected ? accent : theme.border }}>
                  <Text style={{ color: selected ? accent : theme.muted, fontSize: 12, fontWeight: '800' }}>{key === 'views' ? 'Views' : 'Likes'} ({value})</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView style={{ maxHeight: 320, marginBottom: 14 }}>
            {loading ? (
              <ActivityIndicator color={theme.primary} style={{ paddingVertical: 30 }} />
            ) : error ? (
              <View style={{ padding: 20, borderRadius: 16, backgroundColor: theme.background }}><Text style={{ color: '#fca5a5', fontSize: 12, textAlign: 'center' }}>{error}</Text></View>
            ) : !canViewIdentities ? (
              <View style={{ padding: 22, borderRadius: 16, backgroundColor: theme.background, alignItems: 'center' }}>
                <Ionicons name="shield-lock-outline" size={25} color={theme.primary} />
                <Text style={{ color: theme.text, fontSize: 13, fontWeight: '800', marginTop: 9 }}>Private listing activity</Text>
                <Text style={{ color: theme.muted, fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 5 }}>Only the listing owner can see the identities and locations of people who viewed or liked this listing.</Text>
              </View>
            ) : activeList.length === 0 ? (
              <View style={{ padding: 24, borderRadius: 16, backgroundColor: theme.background, alignItems: 'center' }}>
                <Text style={{ color: theme.muted, fontSize: 12 }}>No recorded {tab === 'views' ? 'views' : 'likes'} yet for this listing.</Text>
              </View>
            ) : (
              activeList.map((entry, index) => {
                const timestamp = entry.viewed_at || entry.liked_at;
                const name = entry.full_name?.trim() || 'Becho member';
                return (
                  <View key={`${entry.viewer_id || entry.user_id || 'member'}-${timestamp || index}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 16, backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border, marginBottom: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: `${theme.primary}22`, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: theme.primary, fontWeight: '900', fontSize: 14 }}>{name.slice(0, 1).toUpperCase()}</Text>
                      </View>
                      <View style={{ marginLeft: 10, flex: 1 }}>
                        <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700' }}>{name}</Text>
                        <Text style={{ color: theme.muted, fontSize: 10, marginTop: 2 }} numberOfLines={1}>{entry.city || 'Location not provided'} · {tab === 'views' ? 'Viewed listing' : 'Liked listing'}</Text>
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
                      <Text style={{ color: theme.primary, fontSize: 10, fontWeight: '700' }}>{timestamp ? formatTimeAgo(timestamp) : 'Recently'}</Text>
                      {timestamp && <Text style={{ color: theme.muted, fontSize: 9, marginTop: 2 }}>{new Date(timestamp).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text>}
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          <TouchableOpacity onPress={() => { onClose(); router.push(`/listing/${listingId}`); }} style={{ backgroundColor: theme.primary, paddingVertical: 14, borderRadius: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            <Ionicons name="open-outline" size={17} color="#052e16" />
            <Text style={{ color: '#052e16', fontSize: 13, fontWeight: '900' }}>Open full listing</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
