import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import React from 'react';
import { Platform, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { signOutSafely } from '../lib/session';
import { AppText as Text } from './app-text';
import { useAppPreferences } from '../lib/app-preferences';
import { isPlatformOwner, useAuth } from '../lib/auth-context';
import { usePlatformSettings } from '../lib/platform-settings';
import { TourTarget } from '../lib/tour-context';

const SIDEBAR_WIDTH = 258;
export function DesktopSidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const { theme, t } = useAppPreferences();
  const { user, profile } = useAuth();
  const { settings } = usePlatformSettings();
  if (Platform.OS !== 'web' || width < 1024) return null;
  const items: { path: '/' | '/chats' | '/orders' | '/profile' | '/settings'; label: string; icon: keyof typeof Ionicons.glyphMap; group: 'Discover' | 'Workspace' | 'Account' }[] = [
    { path: '/', label: t('explore'), icon: 'compass-outline', group: 'Discover' },
    { path: '/chats', label: t('chats'), icon: 'chatbubble-ellipses-outline', group: 'Workspace' },
    { path: '/orders', label: t('activity'), icon: 'stats-chart-outline', group: 'Workspace' },
    { path: '/profile', label: t('profile'), icon: 'person-outline', group: 'Account' },
    { path: '/settings', label: t('settings'), icon: 'settings-outline', group: 'Account' },
  ];
  const canCreate = settings.allow_listings || isPlatformOwner(user);
  const displayName = profile?.full_name?.trim() || user?.email?.split('@')[0] || 'Your account';
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
  return (
    <View accessibilityLabel="Main navigation" style={{ width: SIDEBAR_WIDTH, height: '100%', paddingHorizontal: 18, paddingTop: 22, paddingBottom: 18, borderRightWidth: 1, borderRightColor: theme.border, backgroundColor: theme.surface, zIndex: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 30, paddingHorizontal: 4 }}>
        <View style={{ width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primary, marginRight: 11 }}><Ionicons name="pricetag" size={18} color="#0B1713" /></View>
        <View><Text style={{ color: theme.text, fontSize: 17, fontWeight: '900', letterSpacing: 1.2 }}>BECHO</Text><Text style={{ color: theme.muted, fontSize: 9, letterSpacing: 0.6 }}>{t('tagline')}</Text></View>
      </View>
      <TourTarget id="nav-create" className="mb-7 w-full">
        <TouchableOpacity onPress={() => router.push('/(tabs)/post')} disabled={!canCreate} accessibilityRole="button" accessibilityLabel={t('createListing')} style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: theme.primary, opacity: canCreate ? 1 : 0.5 }}>
          <Ionicons name="add" size={18} color="#0B1713" /><Text style={{ marginLeft: 8, color: '#0B1713', fontSize: 12, fontWeight: '900' }}>{t('createListing')}</Text>
        </TouchableOpacity>
      </TourTarget>
      {(['Discover', 'Workspace', 'Account'] as const).map((group) => (
        <View key={group} style={{ marginBottom: 23 }}>
          <Text style={{ color: theme.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.35, textTransform: 'uppercase', paddingHorizontal: 10, marginBottom: 9 }}>{group}</Text>
          {items.filter((item) => item.group === group).map((item) => {
            const active = item.path === '/' ? pathname === '/' || pathname === '/index' : pathname.startsWith(item.path);
            const targetId = item.path === '/chats' ? 'nav-chats' : item.path === '/orders' ? 'nav-activity' : item.path === '/profile' ? 'nav-profile' : item.path === '/' ? 'nav-explore' : null;
            const button = <TouchableOpacity onPress={() => router.push(item.path)} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={item.label} style={{ minHeight: 43, flexDirection: 'row', alignItems: 'center', borderRadius: 8, paddingHorizontal: 11, marginBottom: 3, backgroundColor: active ? `${theme.primary}18` : 'transparent', borderLeftWidth: 2, borderLeftColor: active ? theme.primary : 'transparent' }}>
              <Ionicons name={item.icon} size={18} color={active ? theme.primary : theme.muted} /><Text style={{ marginLeft: 12, color: active ? theme.text : theme.muted, fontSize: 12, fontWeight: active ? '800' : '600' }}>{item.label}</Text>{active ? <View style={{ marginLeft: 'auto', width: 5, height: 5, borderRadius: 3, backgroundColor: theme.primary }} /> : null}
            </TouchableOpacity>;
            return targetId ? <TourTarget key={item.path} id={targetId} className="w-full">{button}</TourTarget> : <View key={item.path}>{button}</View>;
          })}
        </View>
      ))}
      <View style={{ flex: 1 }} />
      <View style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 15 }}>
        {user ? <TouchableOpacity onPress={() => router.push('/profile')} activeOpacity={0.8} style={{ flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 10, backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border, marginBottom: 10 }}>
          <View style={{ width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: `${theme.primary}25` }}><Text style={{ color: theme.primary, fontSize: 12, fontWeight: '900' }}>{initials || 'U'}</Text></View>
          <View style={{ flex: 1, marginLeft: 9, minWidth: 0 }}><Text numberOfLines={1} style={{ color: theme.text, fontSize: 11, fontWeight: '800' }}>{displayName}</Text><Text numberOfLines={1} style={{ color: theme.muted, fontSize: 9, marginTop: 2 }}>{user.email || 'Marketplace account'}</Text></View>
          <Ionicons name="chevron-forward" size={14} color={theme.muted} />
        </TouchableOpacity> : null}
        <TouchableOpacity onPress={() => { if (typeof window !== 'undefined' && window.confirm('Sign out of Becho?')) void signOutSafely(user?.id); }} disabled={!user} accessibilityRole="button" accessibilityLabel={t('signOut')} style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', borderRadius: 8, paddingHorizontal: 11, borderWidth: 1, borderColor: 'rgba(217,119,128,0.24)', backgroundColor: 'rgba(217,119,128,0.07)', opacity: user ? 1 : 0.45 }}>
          <Ionicons name="log-out-outline" size={18} color="#D97780" /><Text style={{ marginLeft: 10, color: '#D97780', fontSize: 11, fontWeight: '800' }}>{t('signOut')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
